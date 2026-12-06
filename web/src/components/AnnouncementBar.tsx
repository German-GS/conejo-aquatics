import { PackageSearch, ShieldCheck, Store, Truck } from "lucide-react";

const AVISOS = [
  { icon: ShieldCheck, label: "Cuarentena garantizada" },
  { icon: Store, label: "Retiro en tienda" },
  { icon: Truck, label: "Envíos en el GAM" },
  { icon: PackageSearch, label: "Mayoreo con factura" },
];

// Barra superior con los beneficios de la tienda. En celular se desliza de lado: no se esconde nada.
export function AnnouncementBar() {
  return (
    <div className="bg-ocean-800 text-white">
      <ul className="mx-auto flex max-w-7xl snap-x items-center gap-6 overflow-x-auto px-5 py-2 text-xs font-medium [scrollbar-width:none] lg:justify-center lg:gap-10 lg:px-8 [&::-webkit-scrollbar]:hidden">
        {AVISOS.map(({ icon: Icon, label }) => (
          <li key={label} className="flex shrink-0 snap-start items-center gap-2 text-white/85">
            <Icon className="h-3.5 w-3.5 text-turquoise-400" />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
