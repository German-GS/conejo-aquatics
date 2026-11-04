import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { construirAccesos, type MapaAcciones, type RespuestaAccesos } from './accesos.util.js';

// Eventos de ingreso que Aquatics guarda en su registro de actividad (área «seguridad»).
const MAPA: MapaAcciones = { login_ok: 'ok', login_fallido: 'fallido', intento_bloqueado: 'bloqueo', acceso_denegado: 'denegado' };
const ACCIONES = Object.keys(MAPA);

// La cuenta protegida (administrador del sistema que usa el Panel Conejo) no aparece: ni sus ingresos ni los
// intentos fallidos contra ella. Se descarta por la cuenta atacada (entidad) y también por el correo que se escribió,
// así un intento fallido contra el administrador del sistema nunca aparece, aunque no se haya ligado a la cuenta.
const SIN_CUENTA_PROTEGIDA = `(u.protegido IS NULL OR u.protegido = false)
  AND NOT EXISTS (SELECT 1 FROM usuarios p WHERE p.protegido AND p.id = r.entidad_id)
  AND NOT EXISTS (SELECT 1 FROM usuarios p WHERE p.protegido AND lower(p.email) = lower(substring(r.descripcion from '«([^»]*)»')))`;

@Injectable()
export class AccesosService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async listar(limite: number): Promise<RespuestaAccesos> {
    // En los fallos no hay sesión: el correo que se probó viaja dentro de la descripción, entre «».
    const filas = await this.dataSource.query(
      `SELECT r.id::text AS id, r.creado_en AS "creadoEn", r.accion,
              COALESCE(u.email, substring(r.descripcion from '«([^»]*)»')) AS usuario, r.ip, r.descripcion AS detalle
         FROM registro_actividad r LEFT JOIN usuarios u ON u.id = r.usuario_id
        WHERE r.area = 'seguridad' AND r.accion = ANY($1) AND ${SIN_CUENTA_PROTEGIDA}
        ORDER BY r.creado_en DESC LIMIT $2`,
      [ACCIONES, limite],
    );
    const conteos24h = await this.dataSource.query(
      `SELECT r.accion, COUNT(*)::int AS n
         FROM registro_actividad r LEFT JOIN usuarios u ON u.id = r.usuario_id
        WHERE r.area = 'seguridad' AND r.accion = ANY($1) AND ${SIN_CUENTA_PROTEGIDA} AND r.creado_en > now() - interval '24 hours'
        GROUP BY r.accion`,
      [ACCIONES],
    );
    return construirAccesos({ mapa: MAPA, conteos24h, filas });
  }
}
