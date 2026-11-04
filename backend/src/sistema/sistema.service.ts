import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ActividadService } from '../actividad/actividad.service.js';
import { ContabilidadService } from '../contabilidad/contabilidad.service.js';
import { InventarioService } from '../inventario/inventario.service.js';
import { StorageService } from '../common/storage/storage.service.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { Usuario } from '../usuarios/usuario.entity.js';
import { fechaHoyCostaRica, sumarDias } from '../common/util/fecha.js';
import { redondear } from '../common/util/numero.js';

const num = (v: unknown) => Number(v ?? 0);

type Nivel = 'ok' | 'aviso' | 'error';
type Control = { clave: string; titulo: string; nivel: Nivel; valor: string; detalle: string };

// Evita la "inyección de fórmulas": una celda que empiece con = + - @ se
// interpretaría como fórmula al abrir el CSV en Excel. Los textos de la
// bitácora pueden traer cosas que escribió un tercero (ej. un correo de login).
function celdaCsv(valor: unknown): string {
  let t = valor === null || valor === undefined ? '' : String(valor);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}

@Injectable()
export class SistemaService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly contabilidad: ContabilidadService,
    private readonly inventario: InventarioService,
    private readonly storage: StorageService,
    private readonly usuariosService: UsuariosService,
    private readonly actividad: ActividadService,
  ) {}

  // ---------------- Monitoreo ----------------

  async estado() {
    const t0 = Date.now();
    await this.dataSource.query('SELECT 1');
    const latenciaMs = Date.now() - t0;
    const [{ server_version }] = (await this.dataSource.query('SHOW server_version')) as { server_version: string }[];

    let almacenamiento: { tipo: string; ok: boolean; archivos: number | null; latenciaMs: number | null };
    const t1 = Date.now();
    try {
      const nombres = await this.storage.listarNombres();
      almacenamiento = {
        tipo: process.env.GCS_BUCKET ? 'Google Cloud Storage' : 'Disco local',
        ok: true,
        archivos: nombres.size,
        latenciaMs: Date.now() - t1,
      };
    } catch {
      almacenamiento = {
        tipo: process.env.GCS_BUCKET ? 'Google Cloud Storage' : 'Disco local',
        ok: false,
        archivos: null,
        latenciaMs: null,
      };
    }

    const [c] = (await this.dataSource.query(`
      SELECT
        (SELECT count(*) FROM usuarios)::int AS usuarios,
        (SELECT count(*) FROM usuarios WHERE activo)::int AS usuarios_activos,
        (SELECT count(*) FROM clientes)::int AS clientes,
        (SELECT count(*) FROM inventario_items)::int AS productos,
        (SELECT count(*) FROM facturas)::int AS facturas,
        (SELECT count(*) FROM pagos)::int AS pagos,
        (SELECT count(*) FROM asientos_contables)::int AS asientos,
        (SELECT count(*) FROM registro_actividad)::int AS actividad
    `)) as Record<string, number>[];

    const seguridadFilas = (await this.dataSource.query(`
      SELECT accion, count(*)::int AS n FROM registro_actividad
      WHERE area = 'seguridad' AND creado_en > now() - interval '24 hours' GROUP BY accion
    `)) as { accion: string; n: number }[];
    const porAccion = Object.fromEntries(seguridadFilas.map((f) => [f.accion, f.n]));
    const ipsTop = (await this.dataSource.query(`
      SELECT ip, count(*)::int AS intentos FROM registro_actividad
      WHERE accion = 'login_fallido' AND ip IS NOT NULL AND creado_en > now() - interval '24 hours'
      GROUP BY ip ORDER BY intentos DESC LIMIT 5
    `)) as { ip: string; intentos: number }[];

    return {
      servicio: {
        revision: process.env.K_REVISION ?? 'local',
        servicio: process.env.K_SERVICE ?? 'desarrollo local',
        entorno: process.env.NODE_ENV ?? 'development',
        node: process.version,
        uptimeSegundos: Math.round(process.uptime()),
        memoriaMB: Math.round(process.memoryUsage().rss / 1_048_576),
        hora: new Date().toISOString(),
      },
      base: { ok: true, latenciaMs, version: server_version },
      almacenamiento,
      conteos: c,
      seguridad24h: {
        loginsFallidos: porAccion['login_fallido'] ?? 0,
        intentosBloqueados: porAccion['intento_bloqueado'] ?? 0,
        accesosDenegados: porAccion['acceso_denegado'] ?? 0,
        ipsTop,
      },
      controles: await this.controles(),
    };
  }

  // Revisiones de integridad. 'error' = algo está mal y hay que corregirlo;
  // 'aviso' = dato incompleto que conviene completar.
  async controles(rapido = false): Promise<Control[]> {
    const q = async (sql: string) => num(((await this.dataSource.query(sql)) as { n: string }[])[0].n);
    const control = await this.contabilidad.control();
    const concil = await this.conciliaciones();
    const sinAsientoMov = control.movimientosSinAsiento.reduce((s, m) => s + m.cantidad, 0);
    const [facSin, pagSin, preciosMal, stockNeg, stockSinCosto] = await Promise.all([
      q(`SELECT count(*) n FROM facturas f WHERE f."estadoCobro" <> 'anulada' 
         AND NOT EXISTS (SELECT 1 FROM asientos_contables a WHERE a.origen_tipo = 'factura_venta' AND a.origen_id = f.id)`),
      q(`SELECT count(*) n FROM pagos p WHERE NOT p.anulado
         AND NOT EXISTS (SELECT 1 FROM asientos_contables a WHERE a.origen_tipo = 'pago_cobro' AND a.origen_id = p.id)`),
      q(`SELECT count(*) n FROM inventario_items WHERE precio_mayoreo >= precio_detalle`),
      q(`SELECT count(*) n FROM inventario_items WHERE stock < 0`),
      q(`SELECT count(*) n FROM inventario_items WHERE stock > 0 AND (costo_unitario IS NULL OR costo_unitario = 0)`),
    ]);
    // La revisión de fotos recorre el almacenamiento: se omite en la versión rápida (campanita).
    const fotos = rapido ? 0 : (await this.inventario.fotosFaltantes()).length;
    const concilMal = concil.filter((c) => !c.informativo && !c.cuadra);

    const ctl = (clave: string, titulo: string, n: number, nivelSiMal: Nivel, detalleOk: string, detalleMal: string): Control => ({
      clave,
      titulo,
      nivel: n === 0 ? 'ok' : nivelSiMal,
      valor: String(n),
      detalle: n === 0 ? detalleOk : detalleMal,
    });

    return [
      {
        clave: 'mayor_cuadra',
        titulo: 'El libro mayor cuadra',
        nivel: control.cuadra ? 'ok' : 'error',
        valor: control.cuadra ? 'Sí' : 'No',
        detalle: `Debe ${redondear(control.totalDebe)} · Haber ${redondear(control.totalHaber)}; ${control.asientosDescuadrados} asientos descuadrados.`,
      },
      ctl('conciliaciones', 'Conciliaciones con los auxiliares', concilMal.length, 'error', 'Cuentas por cobrar, caja, ventas y costo de ventas coinciden con sus documentos.', `No coinciden: ${concilMal.map((c) => c.concepto).join(', ')}.`),
      ctl('asientos_sin_origen', 'Asientos sin documento de origen', control.asientosSinOrigen, 'error', 'Todo asiento tiene su documento (o está reversado).', 'Hay asientos cuyo documento ya no existe: reversalos desde Correcciones contables.'),
      ctl('facturas_sin_asiento', 'Facturas sin asiento de venta', facSin, 'error', 'Toda factura vigente está asentada.', 'Hay facturas vigentes sin su asiento de venta.'),
      ctl('pagos_sin_asiento', 'Pagos sin asiento de cobro', pagSin, 'error', 'Todo pago vigente está asentado.', 'Hay pagos vigentes sin su asiento.'),
      ctl('stock_negativo', 'Productos con stock negativo', stockNeg, 'error', 'Ningún producto tiene stock negativo.', 'Hay productos con stock negativo.'),
      ctl('movimientos_sin_asiento', 'Movimientos de inventario sin asiento', sinAsientoMov, 'aviso', 'Todo movimiento valorado está asentado.', 'Entraron o salieron productos sin costo cargado (₡0): no generan asiento hasta que tengan valor.'),
      ctl('stock_sin_costo', 'Productos con stock y sin costo', stockSinCosto, 'aviso', 'Todo el stock tiene costo.', 'El inventario contable queda por debajo del real hasta cargar el costo.'),
      ctl('precios', 'Productos con mayoreo igual o mayor al detalle', preciosMal, 'aviso', 'Todos los precios cumplen: mayoreo menor que detalle.', 'Hay productos con precios sin definir bien (ver nota en Contabilidad).'),
      ...(rapido ? [] : [ctl('fotos', 'Productos con foto perdida', fotos, 'aviso', 'Todas las fotos existen.', 'Hay productos cuya foto ya no existe en el almacenamiento.')]),
    ];
  }

  // ---------------- Conciliaciones (auxiliar vs. mayor) ----------------

  async conciliaciones() {
    const saldos = await this.contabilidad.saldosPorCuenta();
    const mayor = (codigo: string) => redondear(saldos.get(codigo) ?? 0);

    const [fila] = (await this.dataSource.query(`
      SELECT
        COALESCE((SELECT SUM(total - devuelto) FROM facturas WHERE "estadoCobro" <> 'anulada'), 0) AS facturado,
        COALESCE((SELECT SUM(p.monto) FROM pagos p JOIN facturas f ON f.id = p.factura_id
                  WHERE NOT p.anulado AND f."estadoCobro" <> 'anulada'), 0) AS cobrado,
        COALESCE((SELECT SUM(monto) FROM pagos WHERE NOT anulado), 0) AS cobrado_total,
        COALESCE((SELECT -SUM(cantidad * costo_unitario) FROM movimientos_inventario
                  WHERE tipo IN ('venta_factura', 'devolucion_venta') AND costo_unitario IS NOT NULL), 0) AS costo_ventas,
        COALESCE((SELECT SUM(stock * costo_unitario) FROM inventario_items WHERE costo_unitario IS NOT NULL), 0) AS inventario
    `)) as Record<string, string>[];

    const filas = [
      {
        concepto: 'Cuentas por cobrar (1200)',
        auxiliar: 'Facturas vigentes (netas de notas de crédito) − pagos cobrados',
        valorAuxiliar: redondear(num(fila.facturado) - num(fila.cobrado)),
        valorMayor: mayor('1200'),
        informativo: false,
        nota: '',
      },
      {
        concepto: 'Caja y bancos (1100)',
        auxiliar: 'Pagos vigentes',
        valorAuxiliar: redondear(num(fila.cobrado_total)),
        valorMayor: mayor('1100'),
        informativo: false,
        nota: '',
      },
      {
        concepto: 'Ventas (4000)',
        auxiliar: 'Facturas vigentes, netas de notas de crédito',
        valorAuxiliar: redondear(num(fila.facturado)),
        valorMayor: mayor('4000'),
        informativo: false,
        nota: '',
      },
      {
        concepto: 'Costo de ventas (5100)',
        auxiliar: 'Salidas de inventario por factura',
        valorAuxiliar: redondear(num(fila.costo_ventas)),
        valorMayor: mayor('5100'),
        informativo: false,
        nota: '',
      },
      {
        concepto: 'Inventario (1300 + 1310 + 1320)',
        auxiliar: 'Stock × último costo de cada producto',
        valorAuxiliar: redondear(num(fila.inventario)),
        valorMayor: redondear(mayor('1300') + mayor('1310') + mayor('1320')),
        informativo: true,
        nota: 'Solo informativa: el mayor valora cada ingreso a su costo de ese momento y el producto guarda el último costo, así que puede haber diferencia legítima.',
      },
    ];
    return filas.map((f) => {
      const diferencia = redondear(f.valorAuxiliar - f.valorMayor);
      return { ...f, diferencia, cuadra: Math.abs(diferencia) < 0.01 };
    });
  }

  // ---------------- Usuarios ----------------

  async usuarios() {
    return this.dataSource.query(`
      SELECT u.id, u.nombre, u.email, u.rol, u.activo, u.protegido,
             u.creado_en AS "creadoEn", u.ultimo_acceso AS "ultimoAcceso",
             (SELECT count(*)::int FROM registro_actividad r
               WHERE r.accion = 'login_fallido' AND r.entidad_id = u.id AND r.creado_en > now() - interval '24 hours') AS "fallidos24h"
      FROM usuarios u ORDER BY u.protegido DESC, u.rol, u.nombre
    `);
  }

  async cerrarSesiones(id: string, adminId: string) {
    if (id === adminId) {
      throw new BadRequestException('No podés cerrar tus propias sesiones desde acá: saldrías de la consola.');
    }
    const usuario = await this.dataSource.getRepository(Usuario).findOneBy({ id });
    if (!usuario) throw new NotFoundException('Usuario no encontrado.');
    if (usuario.protegido) throw new BadRequestException('La cuenta del sistema no se toca.');

    await this.usuariosService.cerrarSesiones(id);
    await this.actividad.registrar({
      usuarioId: adminId,
      area: 'sistema',
      accion: 'sesiones_cerradas',
      entidadTipo: 'usuario',
      entidadId: id,
      entidadNombre: usuario.nombre,
      descripcion: `Cerró todas las sesiones abiertas de «${usuario.nombre}» (tendrá que iniciar sesión de nuevo).`,
    });
    return { cerradas: true };
  }

  // Cierra las sesiones de todas las cuentas del personal (menos la de sistema y la de quien lo pide): salen y deben
  // iniciar sesión de nuevo. Para una emergencia (comportamiento sospechoso).
  async cerrarTodasLasSesiones(adminId: string) {
    const [{ n }] = (await this.dataSource.query('SELECT COUNT(*)::int AS n FROM usuarios WHERE NOT protegido AND id <> $1', [adminId])) as { n: number }[];
    await this.dataSource.query('UPDATE usuarios SET token_version = token_version + 1 WHERE NOT protegido AND id <> $1', [adminId]);
    await this.actividad.registrar({
      usuarioId: adminId,
      area: 'sistema',
      accion: 'sesiones_cerradas',
      entidadTipo: 'sesion',
      descripcion: `Cerró las sesiones abiertas de todo el personal (${n} cuentas): tendrán que iniciar sesión de nuevo.`,
    });
    return { cerradas: n };
  }

  // ---------------- Exportaciones (CSV) ----------------

  private rango(desde?: string, hasta?: string) {
    const fin = hasta && /^\d{4}-\d{2}-\d{2}$/.test(hasta) ? hasta : fechaHoyCostaRica();
    const ini = desde && /^\d{4}-\d{2}-\d{2}$/.test(desde) ? desde : sumarDias(fin, -29);
    return { desde: ini, hasta: fin };
  }

  async exportarActividad(adminId: string, desde?: string, hasta?: string) {
    const r = this.rango(desde, hasta);
    const filas = (await this.dataSource.query(
      // creado_en es `timestamp` sin zona y guardado en UTC: se pasa primero
      // de UTC y luego a hora de Costa Rica.
      `SELECT to_char((creado_en AT TIME ZONE 'UTC') AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS') AS fecha,
              area, accion, usuario_nombre, entidad_nombre, descripcion, ip
       FROM registro_actividad
       WHERE ((creado_en AT TIME ZONE 'UTC') AT TIME ZONE 'America/Costa_Rica')::date BETWEEN $1 AND $2
       ORDER BY creado_en LIMIT 50000`,
      [r.desde, r.hasta],
    )) as Record<string, unknown>[];
    const csv = this.armarCsv(
      ['Fecha (hora CR)', 'Área', 'Acción', 'Usuario', 'Entidad', 'Descripción', 'IP'],
      filas.map((f) => [f.fecha, f.area, f.accion, f.usuario_nombre, f.entidad_nombre, f.descripcion, f.ip]),
    );
    await this.registrarExportacion(adminId, 'la bitácora de actividad', r, filas.length);
    return { csv, nombre: `actividad-${r.desde}_a_${r.hasta}.csv` };
  }

  async exportarLibroDiario(adminId: string, desde?: string, hasta?: string) {
    const r = this.rango(desde, hasta);
    const filas = (await this.dataSource.query(
      `SELECT to_char(a.fecha AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS') AS fecha,
              a.id AS asiento, a.descripcion, a.origen_tipo, c.codigo, c.nombre AS cuenta, l.debe, l.haber
       FROM lineas_asiento l
       JOIN asientos_contables a ON a.id = l.asiento_id
       JOIN cuentas_contables c ON c.id = l.cuenta_id
       WHERE (a.fecha AT TIME ZONE 'America/Costa_Rica')::date BETWEEN $1 AND $2
       ORDER BY a.fecha, a.creado_en, l.debe DESC LIMIT 100000`,
      [r.desde, r.hasta],
    )) as Record<string, unknown>[];
    const csv = this.armarCsv(
      ['Fecha (hora CR)', 'Asiento', 'Descripción', 'Origen', 'Cuenta', 'Nombre de la cuenta', 'Debe', 'Haber'],
      filas.map((f) => [f.fecha, f.asiento, f.descripcion, f.origen_tipo, f.codigo, f.cuenta, f.debe, f.haber]),
    );
    await this.registrarExportacion(adminId, 'el libro diario', r, filas.length);
    return { csv, nombre: `libro-diario-${r.desde}_a_${r.hasta}.csv` };
  }

  private armarCsv(encabezados: string[], filas: unknown[][]): string {
    // BOM para que Excel lea bien las tildes.
    return '﻿' + [encabezados, ...filas].map((f) => f.map(celdaCsv).join(',')).join('\r\n');
  }

  private registrarExportacion(adminId: string, que: string, r: { desde: string; hasta: string }, filas: number) {
    return this.actividad.registrar({
      usuarioId: adminId,
      area: 'sistema',
      accion: 'exportacion',
      entidadTipo: 'importacion',
      descripcion: `Exportó ${que} del ${r.desde} al ${r.hasta} (${filas} filas).`,
    });
  }
}
