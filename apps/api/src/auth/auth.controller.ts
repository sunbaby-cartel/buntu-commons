import { BadRequestException, Body, Controller, Header, HttpCode, Inject, Post, UnauthorizedException } from '@nestjs/common';
import { z } from 'zod';
import { Login } from './login.js';
import { Registration } from './registration.js';

export const LOGIN = Symbol('login');
export const REGISTRATION = Symbol('registration');
const loginInput = z.strictObject({ email: z.string().max(254), password: z.string().max(1024) });

/** Do not register this controller until persistent storage and abuse controls are configured. */
@Controller('auth')
export class AuthController {
  constructor(@Inject(LOGIN) private readonly login: Login, @Inject(REGISTRATION) private readonly registration: Registration) {}

  @Post('register')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  async register(@Body() input: unknown) {
    const result = await this.registration.execute(input);
    if (result.kind === 'invalid') throw new BadRequestException('Invalid registration details');
    return { message: 'If the details are eligible, the request has been accepted.' };
  }

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async signIn(@Body() input: unknown) {
    const parsed = loginInput.safeParse(input);
    if (!parsed.success) throw new BadRequestException('Invalid login details');
    const result = await this.login.execute(parsed.data.email, parsed.data.password);
    if (result.kind !== 'success') throw new UnauthorizedException('Invalid credentials');
    return { accessToken: result.accessToken };
  }
}
