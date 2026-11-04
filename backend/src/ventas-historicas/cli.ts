import 'reflect-metadata';
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../app.module.js';
import { VentasHistoricasService } from './ventas-historicas.service.js';

// Uso (desde backend/):
//   npm run ventas-historicas -- <archivo.xlsx>                 simulación (no escribe nada)
//   npm run ventas-historicas -- <archivo.xlsx> --aplicar       importa de verdad
// Opciones: --alias alias.json  --fechas fechas.json  --json (salida completa)
// La base es la de backend/.env (DB_*): confirmá a cuál apunta antes de --aplicar.
async function main() {
  const args = process.argv.slice(2);
  const archivo = args.find((a) => !a.startsWith('--') && a.endsWith('.xlsx'));
  if (!archivo) throw new Error('Indicá el archivo .xlsx a importar.');
  const valor = (flag: string) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const leerJson = (ruta?: string) => (ruta ? (JSON.parse(readFileSync(ruta, 'utf8')) as Record<string, string>) : undefined);
  const opciones = { alias: leerJson(valor('--alias')), fechas: leerJson(valor('--fechas')) };
  const buffer = readFileSync(archivo);

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const servicio = app.get(VentasHistoricasService);
    const ds = app.get(DataSource);
    console.log(`Base: ${String(ds.options.database)} @ ${String((ds.options as { host?: string }).host)}:${String((ds.options as { port?: number }).port)}`);

    if (!args.includes('--aplicar')) {
      const { resumen, plan } = await servicio.previsualizar(buffer, opciones);
      console.log(args.includes('--json') ? JSON.stringify({ resumen, plan }, null, 2) : JSON.stringify(resumen, null, 2));
      if (!args.includes('--json')) {
        console.log('\nProblemas:');
        for (const p of plan.problemas) console.log(` [${p.gravedad}] ${p.donde}: ${p.mensaje}`);
        console.log('\nProductos sin emparejar con el inventario:');
        for (const p of plan.productosSinEmparejar) console.log(` ${String(p.unidades).padStart(4)} u  ${p.producto}`);
      }
      console.log('\nSimulación: no se escribió nada. Agregá --aplicar para importar.');
      return;
    }

    const [admin] = (await ds.query(`SELECT id FROM usuarios WHERE rol = 'administrador' AND activo ORDER BY "creadoEn" ASC LIMIT 1`).catch(() =>
      ds.query(`SELECT id FROM usuarios WHERE rol = 'administrador' LIMIT 1`),
    )) as { id: string }[];
    if (!admin) throw new Error('No hay un usuario administrador para registrar la importación.');
    console.log(JSON.stringify(await servicio.aplicar(buffer, admin.id, opciones), null, 2));
  } finally {
    await app.close();
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
