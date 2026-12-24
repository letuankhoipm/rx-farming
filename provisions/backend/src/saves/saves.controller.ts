import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Put,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { type ApiError, type CloudSaveResponse, type ConflictResponse, isSaveMode, type PutSaveResponse, SAVE_ID_HEADER, type SaveMode } from '@rxf/contracts';
import { saveIdSchema } from '@rxf/contracts/schema';
import { CurrentUser, type RequestUser, SessionGuard } from '../auth/session.guard.js';
import { type SaveBase, SavesService } from './saves.service.js';

const error = (code: ApiError['error'], message?: string): ApiError => (message ? { error: code, message } : { error: code });

function modeOf(value: string): SaveMode {
  if (!isSaveMode(value)) throw new NotFoundException(error('unknown_mode'));
  return value;
}

/** `If-Match: 3` or `If-Match: "3"` is revision 3; `If-None-Match: *` is a first save. Anything else is refused. */
export function saveBaseOf(ifMatch: string | undefined, ifNoneMatch: string | undefined): SaveBase {
  if (ifMatch !== undefined) {
    const match = /^"?(\d{1,9})"?$/.exec(ifMatch.trim());
    if (!match?.[1]) throw new BadRequestException(error('invalid_save', 'If-Match must be a revision number.'));
    return Number(match[1]);
  }
  if (ifNoneMatch?.trim() === '*') return 'new';
  throw new HttpException(error('precondition_required', 'Send If-Match: <revision>, or If-None-Match: * for a first save.'), HttpStatus.PRECONDITION_REQUIRED);
}

@Controller('saves')
@UseGuards(SessionGuard)
export class SavesController {
  constructor(private readonly _saves: SavesService) {}

  @Get(':mode')
  public async get(@Param('mode') mode: string, @CurrentUser() user: RequestUser): Promise<CloudSaveResponse> {
    const save = await this._saves.get(user.id, modeOf(mode));
    if (!save) throw new NotFoundException(error('not_found'));
    return save;
  }

  @Put(':mode')
  @HttpCode(200)
  public async put(
    @Param('mode') mode: string,
    @Body() body: unknown,
    @Headers('if-match') ifMatch: string | undefined,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Headers(SAVE_ID_HEADER) saveIdHeader: string | undefined,
    @CurrentUser() user: RequestUser,
  ): Promise<PutSaveResponse> {
    const saveMode = modeOf(mode);
    const base = saveBaseOf(ifMatch, ifNoneMatch);
    const saveId = saveIdHeader === undefined ? null : saveIdSchema.safeParse(saveIdHeader).data;
    if (saveId === undefined) throw new BadRequestException(error('invalid_save', `${SAVE_ID_HEADER} is not a valid id.`));

    const result = await this._saves.put(user.id, saveMode, body, base, saveId);
    if (result.ok) return result.value;
    switch (result.reason) {
      case 'conflict': {
        if (!result.current) throw new NotFoundException(error('not_found'));
        const conflict: ConflictResponse = { error: 'conflict', current: result.current };
        throw new ConflictException(conflict);
      }
      case 'too_large':
        throw new PayloadTooLargeException(error('too_large'));
      case 'unsupported_version':
        throw new UnprocessableEntityException(error('unsupported_version', 'This save is from a newer game than the server knows.'));
      case 'rate_limited':
        throw new HttpException(error('rate_limited'), HttpStatus.TOO_MANY_REQUESTS);
      case 'invalid_save':
        throw new BadRequestException(error('invalid_save'));
    }
  }
}
