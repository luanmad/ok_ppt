import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { envString } from '../../config/config';

/**
 * 文件存储抽象（一期：本地私有目录，Web 根目录之外）。
 * 数据库与 API 只出现相对存储键（file_key / image_key），绝不出现本机绝对路径。
 * 二期迁对象存储（COS）时只替换本类实现，鉴权与下载令牌逻辑不动。
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger('Storage');

  private materialsRoot = '';
  private uploadRoot = '';
  private previewRoot = '';
  private tmpRoot = '';

  async onModuleInit() {
    const mode = envString('STORAGE_MODE', 'reference');
    this.materialsRoot = this.abs(envString('MATERIALS_ROOT', '../../data/materials/ppt'));
    this.uploadRoot = this.abs(envString('UPLOAD_ROOT', '../../data/materials/uploads'));
    this.previewRoot = this.abs(envString('PREVIEW_ROOT', '../../data/materials/preview'));
    this.tmpRoot = this.abs(envString('TMP_ROOT', '../../data/tmp'));

    await fsp.mkdir(this.uploadRoot, { recursive: true });
    await fsp.mkdir(this.previewRoot, { recursive: true });
    await fsp.mkdir(this.tmpRoot, { recursive: true });
    this.logger.log(`存储模式=${mode}，资料根=${this.materialsRoot}`);
    this.logger.log(`上传根=${this.uploadRoot}，预览根=${this.previewRoot}`);
  }

  get mode() {
    return envString('STORAGE_MODE', 'reference');
  }

  get tmpDir() {
    return this.tmpRoot;
  }

  get previewDir() {
    return this.previewRoot;
  }

  private abs(p: string) {
    return path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
  }

  private safeJoin(root: string, rel: string) {
    if (!rel) throw new BadRequestException('文件键不能为空');
    const rootAbs = path.resolve(root);
    const abs = path.resolve(rootAbs, rel);
    if (abs !== rootAbs && !abs.startsWith(rootAbs + path.sep)) throw new BadRequestException('非法文件路径');
    return abs;
  }

  /** 资料原始文件（file_key 以 uploads/ 开头走可写上传目录，否则走资料根） */
  resolveMaterialPath(fileKey: string) {
    const root = fileKey.startsWith('uploads/') ? this.uploadRoot : this.materialsRoot;
    const rel = fileKey.startsWith('uploads/') ? fileKey.slice('uploads/'.length) : fileKey;
    return this.safeJoin(root, rel);
  }

  resolvePreviewPath(imageKey: string) {
    return this.safeJoin(this.previewRoot, imageKey);
  }

  exists(absPath: string) {
    try {
      return fs.statSync(absPath).isFile();
    } catch {
      return false;
    }
  }

  async statOrNull(absPath: string) {
    try {
      return await fsp.stat(absPath);
    } catch {
      return null;
    }
  }

  /** 预览图是否存在（image_key 相对预览根） */
  previewExists(imageKey: string | null | undefined) {
    if (!imageKey) return false;
    try {
      return this.exists(this.resolvePreviewPath(imageKey));
    } catch {
      return false;
    }
  }

  readMaterial(fileKey: string) {
    const abs = this.resolveMaterialPath(fileKey);
    if (!this.exists(abs)) throw new NotFoundException('文件不存在或已被下架');
    return abs;
  }

  readPreview(imageKey: string) {
    const abs = this.resolvePreviewPath(imageKey);
    if (!this.exists(abs)) throw new NotFoundException('预览图尚未生成');
    return abs;
  }

  /** 后台后台上传：把临时文件移动到可写上传目录，返回相对 file_key */
  async persistUploadedFile(tmpPath: string, code: string, ext: string) {
    const dir = path.join(this.uploadRoot, 'ppt');
    await fsp.mkdir(dir, { recursive: true });
    const target = path.join(dir, `${code}${ext}`);
    try {
      await fsp.rename(tmpPath, target);
    } catch {
      await fsp.copyFile(tmpPath, target);
      await fsp.unlink(tmpPath).catch(() => undefined);
    }
    return `uploads/ppt/${code}${ext}`;
  }

  /** 品牌 Logo 目录（站点设置上传，公开可访问） */
  get brandDir() {
    return path.join(this.uploadRoot, 'brand');
  }

  async persistBrandLogo(tmpPath: string, variant: 'light' | 'dark', ext: string) {
    const dir = this.brandDir;
    await fsp.mkdir(dir, { recursive: true });
    const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext.toLowerCase()) ? ext.toLowerCase() : '.png';
    const name = `${variant}-${Date.now().toString(36)}${safeExt}`;
    const target = path.join(dir, name);
    try {
      await fsp.rename(tmpPath, target);
    } catch {
      await fsp.copyFile(tmpPath, target);
      await fsp.unlink(tmpPath).catch(() => undefined);
    }
    return { name, url: `/api/site/brand/${encodeURIComponent(name)}` };
  }

  /** 用户反馈截图：只允许图片，落 uploads/feedback，仅本人与超管可读 */
  async persistFeedbackImage(tmpPath: string, ext: string) {
    const dir = path.join(this.uploadRoot, 'feedback');
    await fsp.mkdir(dir, { recursive: true });
    const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext.toLowerCase()) ? ext.toLowerCase() : '.png';
    const name = `fb-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}${safeExt}`;
    const target = path.join(dir, name);
    try {
      await fsp.rename(tmpPath, target);
    } catch {
      await fsp.copyFile(tmpPath, target);
      await fsp.unlink(tmpPath).catch(() => undefined);
    }
    return `feedback/${name}`;
  }

  resolveFeedbackImage(imageKey: string) {
    const clean = String(imageKey || '');
    if (!/^feedback\/[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i.test(clean)) throw new NotFoundException('截图不存在');
    const abs = this.safeJoin(this.uploadRoot, clean);
    if (!this.exists(abs)) throw new NotFoundException('截图不存在');
    return abs;
  }

  /** 站点品牌物料：VIP 二维码、首页广告图等，公开可访问 */
  async persistBrandAsset(tmpPath: string, prefix: 'vip-qr' | 'ad', ext: string) {
    const dir = this.brandDir;
    await fsp.mkdir(dir, { recursive: true });
    const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext.toLowerCase()) ? ext.toLowerCase() : '.png';
    const name = `${prefix}-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}${safeExt}`;
    const target = path.join(dir, name);
    try {
      await fsp.rename(tmpPath, target);
    } catch {
      await fsp.copyFile(tmpPath, target);
      await fsp.unlink(tmpPath).catch(() => undefined);
    }
    return { name, url: `/api/site/brand/${encodeURIComponent(name)}` };
  }

  readBrand(name: string) {
    const clean = path.basename(String(name || ''));
    if (!/^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp|svg)$/i.test(clean)) throw new NotFoundException('Logo 不存在');
    const abs = path.join(this.brandDir, clean);
    if (!this.exists(abs)) throw new NotFoundException('Logo 不存在');
    return abs;
  }

  /** Nginx X-Accel-Redirect 内部转发 URI（仅文件名编码，不暴露真实路径） */
  accelUri(fileKey: string) {
    if (fileKey.startsWith('uploads/')) return `/protected/uploads/${fileKey.slice('uploads/'.length).split('/').map(encodeURIComponent).join('/')}`;
    return `/protected/ppt/${fileKey.split('/').map(encodeURIComponent).join('/')}`;
  }

  accelPreviewUri(imageKey: string) {
    return `/protected/preview/${imageKey.split('/').map(encodeURIComponent).join('/')}`;
  }
}
