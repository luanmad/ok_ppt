import { Module } from '@nestjs/common';
import { FeedbackController } from './feedback.controller';
import { FeedbackService } from './feedback.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController, FeedbackController],
  providers: [NotificationsService, FeedbackService],
  exports: [NotificationsService, FeedbackService],
})
export class MessagesModule {}
