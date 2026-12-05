import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';

// Token de acceso del acuario: 32 bytes aleatorios en base64url (43 caracteres).
// En la base solo se guarda su hash, así que un volcado de la base no sirve para entrar.
const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const DIAS_VIGENCIA_LIQUIDACION = 5;
const PREFIJO_PNG = 'data:image/png;base64,';
const MAX_BYTES_FIRMA = 200_000;

export function generarToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function tokenValido(token: string): boolean {
  return FORMATO_TOKEN.test(token);
}

export function hashDocumento(datos: unknown): string {
  return createHash('sha256').update(JSON.stringify(datos)).digest('hex');
}

export type EstadoLiquidacion = 'pendiente' | 'firmada' | 'vencida' | 'revocada';

// Orden de precedencia: revocada > firmada > vencida > pendiente.
export function estadoLiquidacion(
  enlace: { revocadoEn: Date | null; firmadoEn: Date | null; expiraEn: Date | null },
  ahora: Date = new Date(),
): EstadoLiquidacion {
  if (enlace.revocadoEn) return 'revocada';
  if (enlace.firmadoEn) return 'firmada';
  if (enlace.expiraEn && enlace.expiraEn.getTime() <= ahora.getTime()) return 'vencida';
  return 'pendiente';
}

// La firma se dibuja en el sitio (canvas) y llega como PNG en base64.
// Se valida formato y tamaño antes de guardarla.
export function firmaDesdeDataUrl(dataUrl: string): Buffer {
  if (!dataUrl.startsWith(PREFIJO_PNG)) {
    throw new BadRequestException('Dibujá la firma antes de confirmar.');
  }
  const bytes = Buffer.from(dataUrl.slice(PREFIJO_PNG.length), 'base64');
  if (bytes.length === 0) throw new BadRequestException('Dibujá la firma antes de confirmar.');
  if (bytes.length > MAX_BYTES_FIRMA) throw new BadRequestException('La firma es demasiado grande. Intentá dibujarla de nuevo.');
  return bytes;
}

export function codigoVerificacion(hash: string): string {
  return hash.slice(0, 12).toUpperCase().replace(/(.{4})(?=.)/g, '$1-');
}
