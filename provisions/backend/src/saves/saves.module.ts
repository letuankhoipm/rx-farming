import { Module } from '@nestjs/common';
import { SavesController } from './saves.controller.js';
import { SavesRepository } from './saves.repository.js';
import { createSaveWriteLimiter, SAVE_WRITE_LIMITER, SavesService } from './saves.service.js';

@Module({
  controllers: [SavesController],
  providers: [SavesRepository, SavesService, { provide: SAVE_WRITE_LIMITER, useFactory: createSaveWriteLimiter }],
})
export class SavesModule {}
