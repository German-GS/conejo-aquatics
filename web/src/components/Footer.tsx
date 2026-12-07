import Image from "next/image";
import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import logoBlanco from "../../public/logo-blanco.png";
import type { SitioConfig } from "@/lib/api";

function InstagramIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FacebookIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
      <path d="M15 8h-2a2 2 0 0 0-2 2v10M9 13h6M6 8h3" strokeLinecap="round" />
      <rect x="3" y="3" width="18" height="18" rx="4" />
    </svg>
  );
}

const COLUMNS = [
  {
    title: "Tienda",
    links: [
      { label: "Peces", href: "/comprar?q=peces" },
      { label: "Plantas acuáticas", href: "/comprar?q=planta" },
      { label: "Equipo y filtros", href: "/comprar?q=filtro" },
      { label: "Alimento y salud", href: "/comprar?q=alimento" },
    ],
  },
  {
    title: "Ayuda",
    links: [
      { label: "Cómo comprar", href: "/ayuda#como-comprar" },
      { label: "Envíos y retiro", href: "/ayuda#envios-y-retiro" },
      { label: "Cuenta mayorista", href: "/ayuda#cuenta-mayorista" },
      { label: "Preguntas frecuentes", href: "/ayuda#preguntas-frecuentes" },
    ],
  },
];

export function Footer({ config }: { config: SitioConfig }) {
  return (
    <footer className="mt-10 bg-abyss-950 text-mist-100/80">
      <div className="mx-auto max-w-7xl px-5 py-16 lg:px-8">
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Image src={logoBlanco} alt="Conejo Aquatics" className="h-14 w-auto" />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-mist-100/60">
              {config.footerDescripcion}
            </p>
            {(config.instagramUrl || config.facebookUrl) && (
              <div className="mt-5 flex gap-3">
                {config.instagramUrl && (
                  <a
                    href={config.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <InstagramIcon className="h-4 w-4" />
                  </a>
                )}
                {config.facebookUrl && (
                  <a
                    href={config.facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <FacebookIcon className="h-4 w-4" />
                  </a>
                )}
              </div>
            )}
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-semibold text-white">
                {col.title}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-mist-100/60 transition-colors hover:text-turquoise-300"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h3 className="text-sm font-semibold text-white">Contacto</h3>
            <ul className="mt-4 space-y-3 text-sm text-mist-100/60">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-turquoise-300" />
                {config.direccion}
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-turquoise-300" />
                {config.telefono}
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-turquoise-300" />
                {config.email}
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-mist-100/40 sm:flex-row">
          <p>
            © {new Date().getFullYear()} Conejo Aquatics. Todos los derechos reservados. · Versión {process.env.NEXT_PUBLIC_APP_VERSION} ·{" "}
            {(process.env.NEXT_PUBLIC_APP_COMPILADO ?? "").split("-").reverse().join("/")}
          </p>
          <p>Precios en colones costarricenses (₡)</p>
        </div>
      </div>
    </footer>
  );
}
