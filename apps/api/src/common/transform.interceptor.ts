import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((data) => {
        const res = context.switchToHttp().getResponse();
        if (res.headersSent) return data;
        // 文件流必须原样交给 Nest 管道，不能包成 {success,data} 的 JSON
        if (data instanceof StreamableFile) return data;
        // 双包/多实例场景下 instanceof 可能失效，按能力再兜一层
        if (data && typeof data.getStream === 'function' && typeof data.getHeaders === 'function') return data;
        if (data && typeof data === 'object' && (data as any).success === false) return data;
        return { success: true, data: data === undefined ? null : data };
      }),
    );
  }
}
