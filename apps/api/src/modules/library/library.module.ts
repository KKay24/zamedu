import { Module } from '@nestjs/common';
import { LibraryController } from './library.controller';
import { LibraryService } from './library.service';
import { LibraryStorageAdapter } from './storage/library-storage.adapter';
import { MalwareScannerAdapter } from './storage/malware-scanner.adapter';

@Module({
  controllers: [LibraryController],
  providers: [LibraryService, LibraryStorageAdapter, MalwareScannerAdapter],
  exports: [LibraryService],
})
export class LibraryModule {}
