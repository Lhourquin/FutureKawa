import { Body, Controller, Header, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiOperation, ApiProperty, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { AuthService } from './auth.service';
import { Public } from './public.decorator';

class LoginDto {
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ format: 'password', writeOnly: true })
  @IsString()
  @Length(1, 128)
  password!: string;
}

class TokenDto {
  @ApiProperty()
  accessToken!: string;
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @Public()
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: 'Authentification → JWT', description: 'Retourne un token Bearer à inclure dans le header Authorization.' })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ type: TokenDto, description: 'Token JWT valide 1 h.' })
  @ApiUnauthorizedResponse({ description: 'Identifiants invalides.' })
  login(@Body() body: LoginDto): Promise<TokenDto> {
    return this.authService.login(body.email, body.password);
  }
}
