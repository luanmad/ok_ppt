import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((data) => {
        const res = context.switchToHttp().getResponse();
        if (res.headersSent) return data;
        if (data && typeof data === 'object' && (data as any).success === false) return data;
        return { success: true, data: data === undefined ? null : data };
      }),
    );
  }
}
