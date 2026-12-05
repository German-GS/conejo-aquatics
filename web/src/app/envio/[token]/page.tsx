import { EnvioProducto } from "@/components/acuario/EnvioProducto";

export default async function EnvioPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <EnvioProducto token={token} />;
}
