import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { filtroValido, paraLike, type FilaAuditoria, type FiltroAuditoria, type RespuestaAuditoria } from './auditoria.util.js';

// Lo que Aquatics anota en su registro de actividad, dicho en lenguaje claro.
export const ETIQUETAS: Record<string, string> = {
  item_crear: 'Creó un producto', item_editar: 'Modificó un producto', item_eliminar: 'Eliminó un producto', item_imagen: 'Cambió la imagen de un producto',
  categoria_crear: 'Creó una categoría', categoria_editar: 'Modificó una categoría', categoria_eliminar: 'Eliminó una categoría',
  marca_crear: 'Creó una marca', marca_editar: 'Modificó una marca', marca_eliminar: 'Eliminó una marca',
  stock_ingreso: 'Ingresó stock', stock_ajuste: 'Ajustó el stock', stock_traslado: 'Trasladó stock entre ubicaciones', lote_ingreso: 'Ingresó un lote', lote_disponible: 'Dejó un lote disponible',
  ubicacion_crear: 'Creó una ubicación', ubicacion_editar: 'Modificó una ubicación',
  consignacion_venta: 'Venta en consignación', consignacion_cobro: 'Cobro a un acuario', consignacion_conteo: 'Conteo de un acuario', consignacion_compensar: 'Compensación con un acuario', consignacion_pago: 'Pago a un acuario', consignacion_anular: 'Anuló una venta en consignación',
  mortalidad: 'Registró mortalidad', importacion: 'Importó inventario',
  factura_crear: 'Creó una factura', factura_anular: 'Anuló una factura', pago_registrar: 'Registró un pago', pago_anular: 'Anuló un pago',
  cliente_crear: 'Creó un cliente', cliente_editar: 'Modificó un cliente',
  usuario_crear: 'Creó un usuario', usuario_editar: 'Modificó un usuario', usuario_eliminar: 'Eliminó un usuario',
  usuario_password: 'Cambió la contraseña de un usuario', usuario_password_propia: 'Cambió su propia contraseña', usuario_permiso: 'Cambió permisos de un usuario',
  login_ok: 'Inició sesión', login_fallido: 'Intento de inicio de sesión fallido', intento_bloqueado: 'Intento bloqueado', acceso_denegado: 'Acceso denegado',
  cuenta_bloqueada: 'Cuenta bloqueada', ip_no_permitida: 'IP no permitida', dos_pasos_fallido: 'Segundo paso fallido', clave_cambiada: 'Clave cambiada',
  sesiones_cerradas: 'Cerró sesiones', asiento_manual: 'Creó un asiento manual', asiento_reversado: 'Reversó un asiento', exportacion: 'Exportó datos',
  asiento_generado: 'Se generó un asiento contable',
};
const ERRORES = ['login_fallido', 'intento_bloqueado', 'acceso_denegado', 'cuenta_bloqueada', 'ip_no_permitida', 'dos_pasos_fallido'];

// La cuenta protegida (administrador del sistema que usa el Panel Conejo) no aparece: ni lo que hace ni los intentos
// contra ella. Los asientos que el sistema genera solos (ventas, pagos, movimientos de inventario) se suman como
// «contabilidad»; los manuales ya están anotados por quien los hizo.
const BASE = `
  SELECT r.id::text AS id, r.creado_en AS fecha, r.usuario_nombre AS usuario, u.rol::text AS rol, r.area, r.accion,
         r.descripcion AS detalle, r.ip, r.cambios, (r.accion = ANY($1)) AS error
    FROM registro_actividad r LEFT JOIN usuarios u ON u.id = r.usuario_id
   WHERE (u.protegido IS NOT TRUE)
     AND NOT EXISTS (SELECT 1 FROM usuarios p WHERE p.protegido AND p.id = r.entidad_id)
     AND NOT EXISTS (SELECT 1 FROM usuarios p WHERE p.protegido AND lower(p.email) = lower(substring(r.descripcion from '«([^»]*)»')))
  UNION ALL
  SELECT 'asiento-' || a.id::text, a.creado_en, 'Automático', NULL, 'contabilidad', 'asiento_generado',
         a.descripcion || ' (' || a.origen_tipo || ')', NULL, NULL, false
    FROM asientos_contables a
   WHERE a.origen_tipo IS NOT NULL AND a.origen_tipo <> 'ajuste_manual'`;

@Injectable()
export class AuditoriaService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async listar(q: Record<string, unknown>): Promise<RespuestaAuditoria> {
    const f = filtroValido(q);
    const sinArea = this.condiciones(f, false);
    const conArea = this.condiciones(f, true);

    const [{ total }] = (await this.dataSource.query(`SELECT COUNT(*)::int AS total FROM (${BASE}) t WHERE ${conArea.sql}`, [ERRORES, ...conArea.params])) as { total: number }[];
    const areas = (await this.dataSource.query(`SELECT area, COUNT(*)::int AS total FROM (${BASE}) t WHERE ${sinArea.sql} GROUP BY area ORDER BY total DESC`, [ERRORES, ...sinArea.params])) as { area: string; total: number }[];
    const n = conArea.params.length;
    const filas = (await this.dataSource.query(
      `SELECT * FROM (${BASE}) t WHERE ${conArea.sql} ORDER BY fecha DESC, id DESC LIMIT $${n + 2} OFFSET $${n + 3}`,
      [ERRORES, ...conArea.params, f.limite, (f.pagina - 1) * f.limite],
    )) as { id: string; fecha: Date; usuario: string; rol: string | null; area: string; accion: string; detalle: string; ip: string | null; cambios: FilaAuditoria['cambios']; error: boolean }[];

    return {
      desde: f.desde,
      hasta: f.hasta,
      total,
      pagina: f.pagina,
      limite: f.limite,
      areas,
      filas: filas.map((r) => ({
        id: r.id,
        creadoEn: new Date(r.fecha).toISOString(),
        usuario: r.usuario,
        rol: r.rol,
        area: r.area,
        accion: ETIQUETAS[r.accion] ?? r.accion,
        detalle: r.detalle,
        ip: r.ip,
        resultado: r.error ? 'error' : 'ok',
        cambios: r.cambios,
      })),
    };
  }

  // Condiciones sobre las columnas de la tabla unida. $1 está reservado para la lista de acciones con error.
  private condiciones(f: FiltroAuditoria, conArea: boolean) {
    const params: unknown[] = [f.desdeTs, f.hastaTs];
    const sql = ['fecha >= $2', 'fecha < $3'];
    const p = (v: unknown) => { params.push(v); return `$${params.length + 1}`; };
    if (conArea && f.area) sql.push(`area = ${p(f.area)}`);
    if (f.usuario) sql.push(`usuario ILIKE ${p(`%${paraLike(f.usuario)}%`)}`);
    if (f.texto) { const t = p(`%${paraLike(f.texto)}%`); sql.push(`(detalle ILIKE ${t} OR accion ILIKE ${t})`); }
    if (f.resultado) sql.push(f.resultado === 'error' ? 'error' : 'NOT error');
    return { sql: sql.join(' AND '), params };
  }
}
