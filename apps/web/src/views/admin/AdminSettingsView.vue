<template>
  <div class="settings">
    <div class="grid">
      <section class="card block">
        <div class="block-head">
          <div>
            <h2>站点基础信息</h2>
            <p>展示在前台头部、页脚与分享卡片中</p>
          </div>
        </div>

        <el-form label-position="top" class="form">
          <div class="two">
            <el-form-item label="站点名称">
              <el-input v-model="form.siteName" maxlength="40" />
            </el-form-item>
            <el-form-item label="副标题">
              <el-input v-model="form.siteSubtitle" maxlength="80" />
            </el-form-item>
          </div>
          <el-form-item label="首屏标签">
            <el-input v-model="form.heroBadge" maxlength="40" placeholder="如：2025 职业生涯规划 · 资料库" />
          </el-form-item>
          <el-form-item label="全站预览页数">
            <div class="limit-row">
              <el-input-number v-model="form.previewLimit" :min="0" :max="500" :step="1" controls-position="right" />
              <span class="limit-tip">0 = 全部展示；填 10 表示所有角色都只能看到前 10 页</span>
            </div>
          </el-form-item>
          <el-form-item label="资料上架时间">
            <div class="limit-row">
              <el-switch v-model="form.showUploadTime" />
              <span class="limit-tip">关闭后详情页隐藏具体上架时间，后台仍保留记录</span>
            </div>
          </el-form-item>
          <el-form-item label="首页主标题">
            <el-input v-model="form.heroTitle" maxlength="60" />
          </el-form-item>
          <el-form-item label="首页描述">
            <el-input v-model="form.heroDesc" type="textarea" :rows="3" maxlength="200" show-word-limit />
          </el-form-item>
          <el-form-item label="顶部公告（留空则不显示）">
            <el-input v-model="form.notice" type="textarea" :rows="2" maxlength="200" placeholder="如：本周新增 120 份环境类专业资料" />
          </el-form-item>
          <el-form-item label="公告跳转链接（选填）">
            <el-input v-model="form.noticeLink" maxlength="500" placeholder="如 /me 或 https://example.com/activity；留空则公告不可点击" />
          </el-form-item>

          <div class="two">
            <el-form-item label="VIP 联系方式">
              <el-input v-model="form.vipContact" maxlength="80" placeholder="微信 / 邮箱 / 说明" />
            </el-form-item>
            <el-form-item label="备案信息">
              <el-input v-model="form.icp" maxlength="80" placeholder="如：粤ICP备xxxxxxxx号" />
            </el-form-item>
          </div>
          <el-form-item label="VIP 二维码（选填）">
            <div class="asset-row">
              <div class="asset-preview qr">
                <img v-if="form.vipQrUrl" :src="form.vipQrUrl" alt="VIP 二维码" />
                <span v-else>未上传</span>
              </div>
              <div class="asset-actions">
                <button type="button" class="pill soft sm" @click="pickAsset('vipQr')">上传二维码</button>
                <button v-if="form.vipQrUrl" type="button" class="link-btn" @click="form.vipQrUrl = ''">移除</button>
                <p>支持 PNG / JPG / WebP，8MB 以内。展示在资料详情页 VIP 联系区域。</p>
              </div>
            </div>
          </el-form-item>
          <el-form-item label="SEO 关键词（英文逗号分隔）">
            <el-input v-model="form.seoKeywords" maxlength="200" />
          </el-form-item>
        </el-form>
      </section>

      <section class="card block">
        <div class="block-head">
          <div>
            <h2>功能开关</h2>
            <p>关闭后对应能力在接口层直接拦截</p>
          </div>
        </div>

        <div class="switches">
          <div v-for="f in featureList" :key="f.key" class="switch-row">
            <div class="sw-text">
              <strong>{{ f.label }}</strong>
              <span>{{ f.desc }}</span>
            </div>
            <el-switch v-model="features[f.key]" />
          </div>
        </div>

        <div class="preview">
          <span class="pv-label">首屏预览</span>
          <div class="pv-hero">
            <small>{{ form.siteSubtitle }}</small>
            <strong>{{ form.siteName }}</strong>
            <p>{{ form.heroTitle }}</p>
          </div>
        </div>

        <div class="save-row">
          <span class="hint">保存后立即对前台生效，变更会写入审计日志</span>
          <button class="pill primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存设置' }}</button>
        </div>
      </section>
      <section class="card block span">
        <div class="block-head">
          <div>
            <h2>下载配额与风险提醒</h2>
            <p>同一套资料重复下载也会计数；超额后当日/当月不能再下载，按北京时间自然日/月自动恢复</p>
          </div>
        </div>
        <div class="quota-grid">
          <div class="quota-item">
            <div class="quota-head">
              <strong>启用日/月配额</strong>
              <el-switch v-model="quota.enabled" />
            </div>
            <span>关闭后只保留原有短时限流</span>
          </div>
          <div class="quota-item">
            <strong>每日上限（套）</strong>
            <el-input-number v-model="quota.dailyLimit" :min="0" :max="10000" :step="1" />
            <span>0 表示不限制；默认 30</span>
          </div>
          <div class="quota-item">
            <strong>每月累计上限（套）</strong>
            <el-input-number v-model="quota.monthlyLimit" :min="0" :max="100000" :step="1" />
            <span>0 表示不限制；默认 100，次月 1 日恢复</span>
          </div>
          <div class="quota-item">
            <div class="quota-head">
              <strong>连续满额风险提醒</strong>
              <el-switch v-model="quota.riskEnabled" />
            </div>
            <span>只生成超管提醒，不自动封号/冻结</span>
          </div>
          <div class="quota-item">
            <strong>连续满额月数</strong>
            <el-input-number v-model="quota.riskMonths" :min="1" :max="12" :step="1" />
            <span>默认 4 个月</span>
          </div>
        </div>
        <div class="save-row">
          <span class="hint">保存后立即生效；风险提醒和人工处置入口在「用户管理」页</span>
          <button class="pill primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存设置' }}</button>
        </div>
      </section>

      <section class="card block span">
        <div class="block-head">
          <div>
            <h2>积分规则</h2>
            <p>普通会员按积分下载；VIP 与超级管理员不扣积分。奖励数值可随时调整，保存后立即生效</p>
          </div>
        </div>
        <div class="quota-grid">
          <div class="quota-item">
            <div class="quota-head">
              <strong>启用积分下载</strong>
              <el-switch v-model="points.enabled" />
            </div>
            <span>关闭后普通会员下载不再扣积分</span>
          </div>
          <div class="quota-item">
            <strong>注册赠送积分</strong>
            <el-input-number v-model="points.registerBonus" :min="0" :max="100000" :step="1" />
            <span>默认 30</span>
          </div>
          <div class="quota-item">
            <div class="quota-head">
              <strong>每日签到</strong>
              <el-switch v-model="points.checkInEnabled" />
            </div>
            <span>每个北京时间自然日只能签到一次</span>
          </div>
          <div class="quota-item">
            <strong>签到奖励积分</strong>
            <el-input-number v-model="points.checkInBonus" :min="0" :max="100000" :step="1" />
            <span>默认 20</span>
          </div>
          <div class="quota-item">
            <strong>每多少 MB 消耗 1 积分</strong>
            <el-input-number v-model="points.mbPerPoint" :min="0.1" :max="1000" :step="0.1" :precision="1" />
            <span>支持 1 位小数；默认 1，即 1MB=1 积分，费用按 0.1 积分向下取整</span>
          </div>
          <div class="quota-item">
            <strong>单次下载最低积分</strong>
            <el-input-number v-model="points.minCost" :min="0.1" :max="10000" :step="0.1" :precision="1" />
            <span>支持 1 位小数；默认 0.1，即 0.1MB 最低扣 0.1 积分</span>
          </div>
        </div>
        <div class="save-row">
          <span class="hint">VIP / 超级管理员免积分；除超级管理员外，所有角色仍受日/月/连续 4 个月满额限制</span>
          <button class="pill primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存设置' }}</button>
        </div>
      </section>

      <section class="card block span">
        <div class="block-head">
          <div>
            <h2>邀请用户获取积分</h2>
            <p>控制邀请注册奖励是否开放、双方各得多少积分，以及前台展示的邀请文案</p>
          </div>
          <span class="promo-state" :class="{ on: points.inviteEnabled }">{{ points.inviteEnabled ? '邀请奖励进行中' : '邀请奖励已关闭' }}</span>
        </div>
        <div class="quota-grid">
          <div class="quota-item">
            <div class="quota-head">
              <strong>启用邀请奖励</strong>
              <el-switch v-model="points.inviteEnabled" />
            </div>
            <span>关闭后仍保留邀请关系，但不再给邀请人和被邀请人发积分</span>
          </div>
          <div class="quota-item">
            <strong>邀请人获得 M 积分</strong>
            <el-input-number v-model="points.inviterBonus" :min="0" :max="100000" :step="1" />
            <span>好友通过邀请链接注册成功后到账，默认 30</span>
          </div>
          <div class="quota-item">
            <strong>被邀请人获得 N 积分</strong>
            <el-input-number v-model="points.inviteeBonus" :min="0" :max="100000" :step="1" />
            <span>在注册赠送积分基础上额外增加，默认 15</span>
          </div>
          <div class="quota-item">
            <strong>邀请标题</strong>
            <el-input v-model="points.inviteTitle" maxlength="40" placeholder="邀请好友，双方得积分" />
            <span>展示在个人中心和已登录用户首页</span>
          </div>
          <div class="quota-item span-two">
            <strong>邀请说明</strong>
            <el-input v-model="points.inviteDesc" type="textarea" :rows="2" maxlength="120" placeholder="好友通过你的邀请链接注册成功后，双方都能获得积分奖励" />
            <span>未登录访客只看到注册/登录提示，不展示任何人的邀请码</span>
          </div>
        </div>
        <div class="save-row">
          <span class="hint">邀请码和邀请链接只对已登录用户展示；未登录访客通过邀请链接进入注册页时，只预填邀请码</span>
          <button class="pill primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存设置' }}</button>
        </div>
      </section>

      <section class="card block span">
        <div class="block-head">
          <div>
            <h2>推广期注册奖励</h2>
            <p>开启后，前 N 名新注册的普通会员在基础注册积分之外，额外获得 M 积分；前台首页与注册页会显示活动提示</p>
          </div>
          <span class="promo-state" :class="{ on: promo.enabled }">{{ promo.enabled ? '活动进行中' : '活动已关闭' }}</span>
        </div>
        <div class="quota-grid">
          <div class="quota-item">
            <div class="quota-head">
              <strong>开启推广奖励</strong>
              <el-switch v-model="promo.enabled" />
            </div>
            <span>开启时开始计数；关闭后再次开启会从 0 重新计数</span>
          </div>
          <div class="quota-item">
            <strong>前 N 名</strong>
            <el-input-number v-model="promo.limit" :min="1" :max="100000" :step="1" />
            <span>按活动开始后的注册顺序计算</span>
          </div>
          <div class="quota-item">
            <strong>额外奖励 M 积分</strong>
            <el-input-number v-model="promo.bonus" :min="0" :max="100000" :step="1" />
            <span>与注册赠送积分叠加发放</span>
          </div>
          <div class="quota-item">
            <strong>活动标题</strong>
            <el-input v-model="promo.title" maxlength="40" placeholder="新用户注册福利" />
            <span>展示在前台提示条和注册页</span>
          </div>
          <div class="quota-item span-two">
            <strong>补充说明</strong>
            <el-input v-model="promo.desc" maxlength="120" placeholder="如：名额有限，先到先得" />
            <span>选填；前台会用活动规则自动显示“前 N 名 / 剩余名额”</span>
          </div>
        </div>
        <div class="promo-stats">
          <span>当前已注册 <b>{{ promoStats?.claimed ?? 0 }}</b> 人</span>
          <span>剩余名额 <b>{{ promoStats?.remaining ?? promo.limit }}</b> 名</span>
          <span class="muted">统计数据来自前台公开接口，保存后自动刷新</span>
        </div>
        <div class="save-row">
          <span class="hint">奖励在注册事务内发放，按 0.1 积分精度记账；推广奖励流水类型为 PROMO_BONUS</span>
          <button class="pill primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存设置' }}</button>
        </div>
      </section>

      <section class="card block span">
        <div class="block-head">
          <div>
            <h2>首页广告栏</h2>
            <p>固定展示在首页首屏下方，可整体点击跳转；关闭后前台立即隐藏</p>
          </div>
          <span class="promo-state" :class="{ on: ad.enabled }">{{ ad.enabled ? '广告已开启' : '广告已关闭' }}</span>
        </div>
        <div class="quota-grid">
          <div class="quota-item">
            <div class="quota-head">
              <strong>启用广告栏</strong>
              <el-switch v-model="ad.enabled" />
            </div>
            <span>关闭后不占用首页版面</span>
          </div>
          <div class="quota-item">
            <strong>角标文字</strong>
            <el-input v-model="ad.label" maxlength="8" placeholder="推广" />
            <span>如“推广 / 合作 / 活动”</span>
          </div>
          <div class="quota-item span-two">
            <strong>广告标题</strong>
            <el-input v-model="ad.title" maxlength="40" placeholder="例如：求职季 · 简历诊断服务" />
            <span>建议 12-24 个字，移动端会自动换行</span>
          </div>
          <div class="quota-item span-two">
            <strong>广告说明</strong>
            <el-input v-model="ad.subtitle" maxlength="120" placeholder="一句话说明广告内容或优惠信息" />
            <span>选填；与标题、图片至少填一项，否则前台不展示</span>
          </div>
          <div class="quota-item">
            <strong>跳转链接</strong>
            <el-input v-model="ad.linkUrl" maxlength="500" placeholder="/me 或 https://example.com" />
            <span>留空时广告仅展示、不可点击；仅允许站内路径或 http(s)</span>
          </div>
          <div class="quota-item">
            <strong>按钮文案</strong>
            <el-input v-model="ad.buttonText" maxlength="12" placeholder="了解详情" />
            <span>仅在有跳转链接时显示</span>
          </div>
        </div>
        <div class="asset-row ad-asset">
          <div class="asset-preview ad">
            <img v-if="ad.imageUrl" :src="ad.imageUrl" alt="广告图" />
            <span v-else>未上传广告图</span>
          </div>
          <div class="asset-actions">
            <button type="button" class="pill soft sm" @click="pickAsset('adImage')">上传广告图</button>
            <button v-if="ad.imageUrl" type="button" class="link-btn" @click="ad.imageUrl = ''">移除</button>
            <p>支持 PNG / JPG / WebP，8MB 以内，建议横图 3:1；不上传时右侧显示品牌色占位图。</p>
          </div>
        </div>
        <div class="save-row">
          <span class="hint">前台限制标题 40 字、说明 120 字、角标 8 字、按钮 12 字；链接会自动过滤危险协议</span>
          <button class="pill primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存设置' }}</button>
        </div>
      </section>

      <section class="card block span">
        <div class="block-head">
          <div>
            <h2>注册邮件发送</h2>
            <p>用于注册、找回密码验证码；授权码 AES-256-GCM 加密后落库，页面不会显示明文</p>
          </div>
          <span class="mail-state" :class="{ on: mail.authCodeConfigured }">
            {{ mail.authCodeConfigured ? '授权码已配置 · ' + (mail.authCodeSource === 'database' ? '后台保存' : '环境变量') : '尚未配置授权码' }}
          </span>
        </div>
        <div class="quota-grid">
          <div class="quota-item">
            <div class="quota-head">
              <strong>启用邮件发送</strong>
              <el-switch v-model="mail.enabled" />
            </div>
            <span>关闭后注册验证码将无法发送</span>
          </div>
          <div class="quota-item">
            <strong>发件邮箱</strong>
            <el-input v-model="mail.fromEmail" placeholder="例如 luanmad_okppt@163.com" />
            <span>163 邮箱需与授权码对应</span>
          </div>
          <div class="quota-item">
            <strong>发件人名称</strong>
            <el-input v-model="mail.fromName" maxlength="60" placeholder="职业规划资料站" />
            <span>收件人看到的发件人名称</span>
          </div>
          <div class="quota-item">
            <strong>SMTP 服务器</strong>
            <el-input v-model="mail.host" placeholder="smtp.163.com" />
            <span>默认 smtp.163.com</span>
          </div>
          <div class="quota-item">
            <strong>SMTP 端口</strong>
            <el-input-number v-model="mail.port" :min="1" :max="65535" :step="1" />
            <span>SSL 常用 465</span>
          </div>
          <div class="quota-item">
            <div class="quota-head">
              <strong>SSL 加密</strong>
              <el-switch v-model="mail.secure" />
            </div>
            <span>465 端口请开启</span>
          </div>
          <div class="quota-item span-two">
            <strong>邮箱授权码</strong>
            <el-input v-model="mailAuthCode" type="password" show-password :placeholder="mail.authCodeConfigured ? '已配置，留空保持不变' : '填写 163 邮箱授权码'" />
            <span>只保存加密密文，不会以明文写入数据库</span>
          </div>
        </div>
        <div class="save-row">
          <span class="hint">修改后立即生效；如果新授权码为空，会继续使用当前已配置的授权码</span>
          <button class="pill primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存设置' }}</button>
        </div>
      </section>

      <section class="card block span">
        <div class="block-head">
          <div>
            <h2>站点风格</h2>
            <p>选择全站默认配色；访客也可以在顶部手动切换，本地选择优先</p>
          </div>
        </div>
        <div class="theme-grid">
          <button
            v-for="t in themes"
            :key="t.key"
            class="theme-card"
            :class="{ on: form.theme === t.key }"
            @click="pickTheme(t.key)"
          >
            <span class="theme-preview" :style="{ background: `linear-gradient(135deg, ${t.colors[0]}, ${t.colors[1]})` }">
              <i></i><i></i><i></i>
            </span>
            <span class="theme-meta">
              <strong>{{ t.name }}<span v-if="t.key === 'navy'" class="theme-default">默认</span></strong>
              <small>{{ t.desc }}</small>
            </span>
            <span class="theme-check">{{ form.theme === t.key ? '✓' : '' }}</span>
          </button>
        </div>
        <p class="theme-tip">保存后作为站点默认；已手动切换过风格的访客会保留自己的选择。</p>
      </section>

      <section class="card block span">
        <div class="block-head">
          <div>
            <h2>站点 Logo</h2>
            <p>支持 PNG / JPG / WebP / SVG，5MB 以内；深色底请上传白色字标版</p>
          </div>
          <div class="logo-actions">
            <span class="hist" v-if="logoHistory.length">已保留 {{ logoHistory.length }} 个历史版本</span>
            <button class="pill ghost sm" :disabled="!logoHistory.length || restoring" @click="restoreLogo">
              {{ restoring ? '恢复中…' : '恢复上一版本' }}
            </button>
          </div>
        </div>

        <div class="logo-grid">
          <div class="logo-card">
            <div class="logo-stage light">
              <img :src="form.logoLightUrl || '/brand/logo-light.png'" alt="浅底 Logo" />
            </div>
            <div class="logo-info">
              <strong>浅色背景版</strong>
              <span>用于顶部导航、页脚等白底位置</span>
              <button class="pill soft sm" @click="pickLogo('light')">上传替换</button>
            </div>
          </div>
          <div class="logo-card">
            <div class="logo-stage dark">
              <img :src="form.logoDarkUrl || '/brand/logo-dark.png'" alt="深底 Logo" />
            </div>
            <div class="logo-info">
              <strong>深色背景版</strong>
              <span>用于后台侧栏、登录页品牌面板</span>
              <button class="pill soft sm" @click="pickLogo('dark')">上传替换</button>
            </div>
          </div>
        </div>
        <p class="logo-tip">上传会自动把当前版本存档，可一键回滚；恢复后前台立即生效。</p>
        <input ref="logoInput" type="file" accept=".png,.jpg,.jpeg,.webp,.svg" hidden @change="uploadLogo" />
        <input ref="vipQrInput" type="file" accept=".png,.jpg,.jpeg,.webp" hidden @change="uploadAsset($event, 'vipQr')" />
        <input ref="adImageInput" type="file" accept=".png,.jpg,.jpeg,.webp" hidden @change="uploadAsset($event, 'adImage')" />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '@/api';
import { errorMessage } from '@/api/http';
import { useSiteStore } from '@/stores/site';
import { THEME_OPTIONS, previewTheme, type ThemeKey } from '@/theme';

const site = useSiteStore();
const saving = ref(false);
const themes = THEME_OPTIONS;
const logoHistory = ref<any[]>([]);
const restoring = ref(false);
const logoInput = ref<HTMLInputElement>();
const vipQrInput = ref<HTMLInputElement>();
const adImageInput = ref<HTMLInputElement>();
const logoVariant = ref<'light' | 'dark'>('light');

const form = reactive<any>({
  siteName: '',
  siteSubtitle: '',
  logoUrl: '',
  logoLightUrl: '/brand/logo-light.png',
  logoDarkUrl: '/brand/logo-dark.png',
  theme: 'navy',
  heroBadge: '2025 职业生涯规划 · 资料库',
  previewLimit: 0,
  showUploadTime: true,
  heroTitle: '',
  heroDesc: '',
  notice: '',
  noticeLink: '',
  vipContact: '',
  vipQrUrl: '',
  icp: '',
  seoKeywords: '',
});

const promo = reactive({
  enabled: false,
  limit: 100,
  bonus: 50,
  title: '新用户注册福利',
  desc: '推广期间，前 100 名注册的普通会员额外赠送 50 积分',
  startedAt: '',
});

const ad = reactive({
  enabled: false,
  label: '推广',
  title: '',
  subtitle: '',
  imageUrl: '',
  linkUrl: '',
  buttonText: '了解详情',
});

const promoStats = computed(() => site.settings?.registerPromo);

const features = reactive<Record<string, boolean>>({
  register: true,
  preview: true,
  download: true,
  bulkDownload: false,
  manualPreview: true,
  wechatLogin: false,
  qqLogin: false,
});

const quota = reactive({
  enabled: true,
  dailyLimit: 30,
  monthlyLimit: 100,
  riskMonths: 4,
  riskEnabled: true,
});

const points = reactive({
  enabled: true,
  registerBonus: 30,
  inviteEnabled: true,
  inviterBonus: 30,
  inviteeBonus: 15,
  inviteTitle: '邀请好友，双方得积分',
  inviteDesc: '好友通过你的邀请链接注册成功后，双方都能获得积分奖励',
  checkInEnabled: true,
  checkInBonus: 20,
  mbPerPoint: 1,
  minCost: 0.1,
});

const mail = reactive<any>({
  enabled: true,
  host: 'smtp.163.com',
  port: 465,
  secure: true,
  fromEmail: '',
  fromName: '职业规划资料站',
  authCodeConfigured: false,
  authCodeSource: 'none',
});
const mailAuthCode = ref('');

const featureList = [
  { key: 'register', label: '开放注册', desc: '关闭后新用户无法注册，仅存量账号可登录' },
  { key: 'preview', label: '分页预览', desc: '关闭后登录用户也无法查看预览图' },
  { key: 'download', label: '原件下载', desc: '关闭后所有下载接口返回「暂未开放」' },
  { key: 'bulkDownload', label: '批量下载', desc: '一期默认关闭，避免整站被一次性打包' },
  { key: 'manualPreview', label: '会员手动生成预览', desc: '关闭后普通会员看不到「立即生成预览」按钮，仅超管可触发转码' },
  { key: 'wechatLogin', label: '微信登录', desc: '二期 OAuth 能力，保持关闭' },
  { key: 'qqLogin', label: 'QQ 登录', desc: '二期 OAuth 能力，保持关闭' },
];

async function load() {
  try {
    const data = await api.adminSettings();
    Object.assign(form, {
      siteName: data.siteName || '',
      siteSubtitle: data.siteSubtitle || '',
      logoUrl: data.logoUrl || '',
      logoLightUrl: data.logoLightUrl || '/brand/logo-light.png',
      logoDarkUrl: data.logoDarkUrl || '/brand/logo-dark.png',
      theme: data.theme || 'navy',
      heroBadge: data.heroBadge || '2025 职业生涯规划 · 资料库',
      previewLimit: Number(data.previewLimit) || 0,
      showUploadTime: data.showUploadTime !== false,
      heroTitle: data.heroTitle || '',
      heroDesc: data.heroDesc || '',
      notice: data.notice || '',
      noticeLink: data.noticeLink || '',
      vipContact: data.vipContact || '',
      vipQrUrl: data.vipQrUrl || '',
      icp: data.icp || '',
      seoKeywords: data.seoKeywords || '',
    });
    Object.assign(features, data.features || {});
    Object.assign(quota, data.downloadQuota || {});
    Object.assign(points, data.points || {});
    Object.assign(promo, data.registerPromo || {});
    Object.assign(ad, data.ad || {});
    Object.assign(mail, data.mail || {});
    mailAuthCode.value = '';
    logoHistory.value = Array.isArray(data.logoHistory) ? data.logoHistory : [];
    await site.fetch(true);
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '站点设置加载失败'));
  }
}

function pickTheme(key: ThemeKey) {
  form.theme = key;
  previewTheme(key);
}

function pickLogo(variant: 'light' | 'dark') {
  logoVariant.value = variant;
  logoInput.value?.click();
}

async function uploadLogo(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.error('Logo 不能超过 5MB');
    return;
  }
  const body = new FormData();
  body.append('file', file);
  body.append('variant', logoVariant.value);
  try {
    const res = await api.adminUploadLogo(body);
    const s = res.settings || {};
    form.logoLightUrl = s.logoLightUrl || form.logoLightUrl;
    form.logoDarkUrl = s.logoDarkUrl || form.logoDarkUrl;
    logoHistory.value = Array.isArray(s.logoHistory) ? s.logoHistory : logoHistory.value;
    ElMessage.success('Logo 已更新，上一版本已存档');
    await site.fetch(true);
  } catch (e: any) {
    ElMessage.error(errorMessage(e, 'Logo 上传失败'));
  }
}

function pickAsset(kind: 'vipQr' | 'adImage') {
  if (kind === 'vipQr') vipQrInput.value?.click();
  else adImageInput.value?.click();
}

async function uploadAsset(event: Event, kind: 'vipQr' | 'adImage') {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) {
    ElMessage.error('图片不能超过 8MB');
    return;
  }
  const body = new FormData();
  body.append('file', file);
  body.append('kind', kind);
  try {
    const res = await api.adminUploadAsset(body);
    const s = res.settings || {};
    if (kind === 'vipQr') {
      form.vipQrUrl = s.vipQrUrl || res.url || '';
    } else {
      Object.assign(ad, s.ad || { imageUrl: res.url });
    }
    ElMessage.success(kind === 'vipQr' ? 'VIP 二维码已更新' : '广告图已更新');
    await site.fetch(true);
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '图片上传失败'));
  }
}

async function restoreLogo() {
  restoring.value = true;
  try {
    const res = await api.adminRestoreLogo();
    if (!res.restored) {
      ElMessage.info('没有可恢复的历史版本');
      return;
    }
    const s = res.settings || {};
    form.logoLightUrl = s.logoLightUrl;
    form.logoDarkUrl = s.logoDarkUrl;
    logoHistory.value = Array.isArray(s.logoHistory) ? s.logoHistory : [];
    ElMessage.success('已恢复到上一版本');
    await site.fetch(true);
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '恢复失败'));
  } finally {
    restoring.value = false;
  }
}

async function save() {
  saving.value = true;
  try {
    await api.adminSaveSettings({
      ...form,
      features: { ...features },
      downloadQuota: { ...quota },
      points: { ...points },
      registerPromo: { ...promo },
      ad: { ...ad },
      mail: { ...mail, authCode: mailAuthCode.value || undefined },
    });
    mailAuthCode.value = '';
    ElMessage.success('站点设置已保存');
    await load();
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '保存失败'));
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 1.25fr 1fr;
  gap: 18px;
  align-items: start;
}
.block {
  padding: 22px 26px 24px;
  border-radius: 18px;
}
.span {
  grid-column: 1 / -1;
}
.theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(186px, 1fr));
  gap: 12px;
}
.limit-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.limit-tip {
  color: var(--ink-3);
  font-size: 12px;
  line-height: 1.5;
}
.theme-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: #fff;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}
.theme-card:hover {
  border-color: var(--brand);
}
.theme-card.on {
  border-color: var(--brand);
  box-shadow: 0 12px 26px -18px rgba(1, 77, 178, 0.5);
}
.theme-preview {
  width: 54px;
  height: 40px;
  border-radius: 10px;
  flex-shrink: 0;
  display: flex;
  align-items: flex-end;
  gap: 4px;
  padding: 7px;
}
.theme-preview i {
  height: 5px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.55);
  flex: 1;
}
.theme-preview i:nth-child(2) {
  height: 9px;
}
.theme-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
  word-break: keep-all;
}
.theme-meta strong {
  font-size: 13px;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 5px;
}
.theme-default {
  font-size: 9.5px;
  font-weight: 600;
  color: var(--brand);
  background: var(--brand-soft, #eaf2ff);
  border-radius: 4px;
  padding: 1px 4px;
}
.theme-meta small {
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--ink-3);
  white-space: normal;
}
.theme-check {
  color: var(--brand);
  font-weight: 700;
}
.theme-tip {
  margin: 12px 0 0;
  font-size: 11px;
  color: var(--ink-3);
}
.logo-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.hist {
  font-size: 11px;
  color: var(--ink-3);
}
.logo-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.logo-card {
  border: 1px solid var(--line);
  border-radius: 14px;
  overflow: hidden;
  background: #fff;
}
.logo-stage {
  height: 96px;
  display: grid;
  place-items: center;
  padding: 10px;
}
.logo-stage.light {
  background: #f4f6fa;
}
.logo-stage.dark {
  background: var(--side-grad);
}
.logo-stage img {
  max-width: 86%;
  max-height: 62px;
  object-fit: contain;
}
.logo-info {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.logo-info strong {
  font-size: 12.5px;
}
.logo-info span {
  font-size: 10.5px;
  color: var(--ink-3);
}
.logo-info .pill {
  margin-top: 8px;
  height: 34px;
  font-size: 12px;
  padding: 0 14px;
  align-self: flex-start;
}
.logo-tip {
  margin: 12px 0 0;
  font-size: 11px;
  color: var(--ink-3);
}
.block-head {
  margin-bottom: 18px;
}
.block-head h2 {
  margin: 0;
  font-size: 15.5px;
}
.block-head p {
  margin: 6px 0 0;
  font-size: 11.5px;
  color: var(--ink-3);
}
.form :deep(.el-form-item) {
  margin-bottom: 16px;
}
.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.switches {
  display: flex;
  flex-direction: column;
}
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 13px 0;
  border-bottom: 1px dashed var(--line);
}
.switch-row:first-child {
  padding-top: 0;
}
.quota-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 14px;
}
.quota-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: #fff;
}
.quota-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.quota-item strong {
  font-size: 13px;
}
.quota-item span {
  font-size: 11px;
  color: var(--ink-3);
}
.quota-item :deep(.el-input-number) {
  width: 100%;
}
.span-two {
  grid-column: span 2;
}
.mail-state {
  font-size: 11px;
  padding: 5px 10px;
  border-radius: 999px;
  background: #f5f7fa;
  color: var(--ink-3);
  white-space: nowrap;
}
.mail-state.on {
  background: #edf9f3;
  color: #1f8a5f;
}
.sw-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.sw-text strong {
  font-size: 13px;
}
.sw-text span {
  font-size: 11px;
  color: var(--ink-3);
}
.preview {
  margin-top: 20px;
}
.pv-label {
  font-size: 10.5px;
  letter-spacing: 0.12em;
  color: var(--ink-3);
  text-transform: uppercase;
}
.pv-hero {
  margin-top: 9px;
  border-radius: 14px;
  padding: 18px 20px;
  background: var(--hero-grad);
  color: #fff;
}
.pv-hero small {
  font-size: 9.5px;
  letter-spacing: 0.14em;
  color: rgba(220, 236, 255, 0.6);
}
.pv-hero strong {
  display: block;
  margin-top: 8px;
  font-size: 15px;
}
.pv-hero p {
  margin: 8px 0 0;
  font-size: 11.5px;
  color: rgba(228, 240, 255, 0.78);
  line-height: 1.7;
}
.save-row {
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
.save-row .pill {
  height: 44px;
  padding: 0 24px;
  font-size: 13.5px;
}
.hint {
  font-size: 11px;
  color: var(--ink-3);
}
.promo-state {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  background: #f5f7fa;
  color: var(--ink-3);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.promo-state.on {
  background: #fff6df;
  color: #8a6100;
}
.promo-stats {
  margin-top: 14px;
  padding: 10px 14px;
  border-radius: 10px;
  background: #f8fafd;
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--ink-2);
}
.promo-stats b {
  color: var(--brand);
  font-size: 14px;
  margin: 0 2px;
}
.promo-stats .muted {
  font-size: 11px;
  color: var(--ink-3);
}
.asset-row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  width: 100%;
}
.asset-preview {
  width: 112px;
  height: 112px;
  border-radius: 12px;
  border: 1px dashed #c9dcf7;
  background: #f6f9fe;
  display: grid;
  place-items: center;
  overflow: hidden;
  flex-shrink: 0;
}
.asset-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.asset-preview span {
  font-size: 11px;
  color: var(--ink-3);
}
.asset-preview.ad {
  width: 210px;
  height: 96px;
}
.asset-preview.ad img {
  object-fit: cover;
}
.asset-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}
.asset-actions p {
  margin: 0;
  font-size: 11px;
  line-height: 1.6;
  color: var(--ink-3);
}
.link-btn {
  border: 0;
  background: transparent;
  padding: 0;
  color: #b45555;
  font-size: 11.5px;
  cursor: pointer;
}
.ad-asset {
  margin-top: 16px;
}
@media (max-width: 1080px) {
  .grid {
    grid-template-columns: 1fr;
  }
  .two {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 720px) {
  .asset-row {
    flex-direction: column;
  }
  .asset-preview.ad {
    width: 100%;
  }
  .save-row {
    flex-direction: column;
    align-items: stretch;
  }
  .save-row .pill {
    width: 100%;
    white-space: nowrap;
  }
  .promo-stats {
    align-items: flex-start;
    flex-direction: column;
    gap: 6px;
  }
}
</style>
