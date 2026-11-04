import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FacturasService } from '../facturacion/facturas.service.js';
import { SistemaService } from '../sistema/sistema.service.js';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { colones } from '../common/util/formato.js';

export type Alerta = {
  clave: string;
  nivel: 'error' | 'aviso' | 'info';
  titulo: string;
  detalle: string;
  to: string;
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const ORDEN = { error: 0, aviso: 1, info: 2 } as const;

// Las alertas NO son eventos que se "leen": son condiciones que hoy requieren
// atención. Aparecen mientras la condición existe y desaparecen solas cuando
// se resuelve (se cobra la factura, se repone el stock…). Cada persona ve solo
// las de las áreas a las que tiene acceso.
@Injectable()
export class NotificacionesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly facturas: FacturasService,
    private readonly sistema: SistemaService,
  ) {}

  async para(usuario: UsuarioAutenticado): Promise<Alerta[]> {
    const alertas: Alerta[] = [];

    if (usuario.permisos.has(Permiso.FACTURACION_GESTIONAR)) {
      const venc = await this.facturas.vencimientos(7);
      const vencidas = venc.filter((f) => f.vencida);
      const porVencer = venc.filter((f) => !f.vencida);
      const destino = usuario.permisos.has(Permiso.PAGOS_REGISTRAR) ? '/pagos' : '/facturacion';
      if (vencidas.length > 0) {
        alertas.push({
          clave: 'facturas_vencidas',
          nivel: 'error',
          titulo: `${plural(vencidas.length, 'factura vencida', 'facturas vencidas')}`,
          detalle: `${colones(vencidas.reduce((s, f) => s + f.saldo, 0))} pendientes de cobro.`,
          to: destino,
        });
      }
      if (porVencer.length > 0) {
        alertas.push({
          clave: 'facturas_por_vencer',
          nivel: 'aviso',
          titulo: `${plural(porVencer.length, 'factura vence', 'facturas vencen')} en los próximos 7 días`,
          detalle: `${colones(porVencer.reduce((s, f) => s + f.saldo, 0))} por cobrar.`,
          to: destino,
        });
      }
    }

    if (usuario.permisos.has(Permiso.INVENTARIO_VER)) {
      const [{ n: bajo }] = (await this.dataSource.query(
        `SELECT count(*)::int AS n FROM inventario_items WHERE stock BETWEEN 1 AND 5`,
      )) as { n: number }[];
      if (bajo > 0) {
        alertas.push({
          clave: 'stock_bajo',
          nivel: 'aviso',
          titulo: plural(bajo, 'producto con stock bajo', 'productos con stock bajo'),
          detalle: 'Quedan 5 unidades o menos.',
          to: '/inventario?filtro=stock-bajo',
        });
      }
      const [{ n: listos }] = (await this.dataSource.query(
        `SELECT count(*)::int AS n FROM lotes
         WHERE estado = 'cuarentena' AND dias_cuarentena_recomendados IS NOT NULL
           AND fecha_ingreso + (dias_cuarentena_recomendados || ' days')::interval <= now()`,
      )) as { n: number }[];
      if (listos > 0) {
        alertas.push({
          clave: 'lotes_listos',
          nivel: 'info',
          titulo: plural(listos, 'lote listo', 'lotes listos') + ' para pasar a disponible',
          detalle: 'Ya cumplieron los días de cuarentena recomendados.',
          to: '/inventario?filtro=animales',
        });
      }
    }

    // Solo el administrador del sistema: salud del sistema y seguridad.
    if (usuario.protegido) {
      const controles = await this.sistema.controles(true);
      for (const c of controles.filter((c) => c.nivel === 'error')) {
        alertas.push({ clave: `control_${c.clave}`, nivel: 'error', titulo: c.titulo, detalle: c.detalle, to: '/sistema' });
      }
      const avisos = controles.filter((c) => c.nivel === 'aviso').length;
      if (avisos > 0) {
        alertas.push({
          clave: 'controles_avisos',
          nivel: 'info',
          titulo: plural(avisos, 'aviso de integridad', 'avisos de integridad'),
          detalle: 'Datos incompletos que conviene completar.',
          to: '/sistema',
        });
      }
      const seg = (await this.dataSource.query(
        `SELECT accion, count(*)::int AS n FROM registro_actividad
         WHERE area = 'seguridad' AND creado_en > now() - interval '24 hours' GROUP BY accion`,
      )) as { accion: string; n: number }[];
      const n = (a: string) => seg.find((s) => s.accion === a)?.n ?? 0;
      if (n('login_fallido') > 0) {
        alertas.push({
          clave: 'logins_fallidos',
          nivel: 'aviso',
          titulo: plural(n('login_fallido'), 'inicio de sesión fallido', 'inicios de sesión fallidos') + ' (24 h)',
          detalle: 'Alguien probó una contraseña incorrecta.',
          to: '/actividad',
        });
      }
      if (n('intento_bloqueado') > 0) {
        alertas.push({
          clave: 'intentos_bloqueados',
          nivel: 'aviso',
          titulo: plural(n('intento_bloqueado'), 'intento bloqueado', 'intentos bloqueados') + ' (24 h)',
          detalle: 'Intentaron modificar la cuenta del sistema o contraseñas de administradores.',
          to: '/actividad',
        });
      }
    }

    return alertas.sort((a, b) => ORDEN[a.nivel] - ORDEN[b.nivel]);
  }
}
