import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Permiso } from '../common/enums/permiso.enum.js';
import type { UsuarioAutenticado } from '../auth/usuario-autenticado.interface.js';
import { colones } from '../common/util/formato.js';
import { numeroFactura } from '../common/util/numero.js';

export type ResultadoBusqueda = {
  tipo: 'producto' | 'lote' | 'cliente' | 'factura';
  id: string;
  titulo: string;
  detalle: string;
  to: string;
};

// Sin tildes ni mayúsculas, igual en el texto buscado y en la columna: así
// "camaron" encuentra "Camarón". translate() porque no hay extensión unaccent.
const SIN_TILDES = (col: string) =>
  `translate(lower(${col}), 'áéíóúüñ', 'aeiouun')`;
const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ñ/g, 'n')
    .trim();


// Búsqueda global de la barra superior. Cada persona solo recibe resultados de
// las áreas a las que tiene acceso; los productos los puede ver cualquiera
// (igual que el Catálogo), pero sin costos.
@Injectable()
export class BusquedaService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async buscar(usuario: UsuarioAutenticado, texto: string): Promise<ResultadoBusqueda[]> {
    const q = normalizar(texto).slice(0, 60);
    if (q.length < 2) return [];
    const patron = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const puede = (p: Permiso) => usuario.permisos.has(p);
    const resultados: ResultadoBusqueda[] = [];

    // Productos: nombre, código o descripción. Los que empiezan igual van primero.
    const productos = (await this.dataSource.query(
      `SELECT id, nombre, codigo, stock, precio_detalle
       FROM inventario_items
       WHERE ${SIN_TILDES('nombre')} LIKE $1 OR ${SIN_TILDES("coalesce(codigo,'')")} LIKE $1
          OR ${SIN_TILDES("coalesce(descripcion,'')")} LIKE $1
       ORDER BY (${SIN_TILDES('nombre')} LIKE $2) DESC, nombre ASC
       LIMIT 6`,
      [patron, `${patron.slice(1)}`],
    )) as { id: string; nombre: string; codigo: string | null; stock: number; precio_detalle: string }[];
    const verInventario = puede(Permiso.INVENTARIO_VER);
    for (const p of productos) {
      resultados.push({
        tipo: 'producto',
        id: p.id,
        titulo: p.nombre,
        detalle: `${p.codigo ? `${p.codigo} · ` : ''}stock ${p.stock} · ${colones(p.precio_detalle)}`,
        to: verInventario ? `/inventario?abrir=${p.id}` : `/catalogo?buscar=${encodeURIComponent(p.nombre)}`,
      });
    }

    if (verInventario) {
      const lotes = (await this.dataSource.query(
        `SELECT l.id, l.numero_lote, l.estado, l.cantidad_disponible, i.id AS item_id, i.nombre
         FROM lotes l JOIN inventario_items i ON i.id = l.item_id
         WHERE ${SIN_TILDES('l.numero_lote')} LIKE $1
         ORDER BY l.fecha_ingreso DESC LIMIT 4`,
        [patron],
      )) as { id: string; numero_lote: string; estado: string; cantidad_disponible: number; item_id: string; nombre: string }[];
      for (const l of lotes) {
        resultados.push({
          tipo: 'lote',
          id: l.id,
          titulo: `Lote ${l.numero_lote}`,
          detalle: `${l.nombre} · ${l.estado} · ${l.cantidad_disponible} disp.`,
          to: `/inventario?abrir=${l.item_id}`,
        });
      }
    }

    if (puede(Permiso.CLIENTES_GESTIONAR)) {
      const clientes = (await this.dataSource.query(
        `SELECT id, nombre, email, "tipoCliente" AS tipo_cliente
         FROM clientes
         WHERE ${SIN_TILDES('nombre')} LIKE $1 OR ${SIN_TILDES('email')} LIKE $1
         ORDER BY nombre ASC LIMIT 5`,
        [patron],
      )) as { id: string; nombre: string; email: string | null; tipo_cliente: string }[];
      for (const c of clientes) {
        resultados.push({
          tipo: 'cliente',
          id: c.id,
          titulo: c.nombre,
          detalle: `${c.email ?? 'sin correo'} · ${c.tipo_cliente === 'mayorista' ? 'mayorista' : 'detalle'}`,
          to: `/clientes?buscar=${encodeURIComponent(c.email ?? c.nombre)}`,
        });
      }
    }

    if (puede(Permiso.FACTURACION_GESTIONAR)) {
      // "000012", "12" o parte del nombre del cliente.
      const soloDigitos = /^\d+$/.test(q) ? String(Number(q)) : null;
      const facturas = (await this.dataSource.query(
        `SELECT f.id, f."numeroConsecutivo" AS numero, f.total, f."estadoCobro" AS estado, c.nombre
         FROM facturas f JOIN clientes c ON c.id = f.cliente_id
         WHERE ($2::text IS NOT NULL AND f."numeroConsecutivo"::text LIKE $2 || '%')
            OR ${SIN_TILDES('c.nombre')} LIKE $1
         ORDER BY f."numeroConsecutivo" DESC LIMIT 5`,
        [patron, soloDigitos],
      )) as { id: string; numero: number; total: string; estado: string; nombre: string }[];
      for (const f of facturas) {
        resultados.push({
          tipo: 'factura',
          id: f.id,
          titulo: `Factura ${numeroFactura(f.numero)}`,
          detalle: `${f.nombre} · ${colones(f.total)} · ${f.estado === 'anulada' ? 'anulada' : f.estado === 'cobrada' ? 'cobrada' : 'por cobrar'}`,
          to: `/facturacion?buscar=${numeroFactura(f.numero)}`,
        });
      }
    }

    return resultados;
  }
}
