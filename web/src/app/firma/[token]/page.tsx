import { FirmaLiquidacion } from "@/components/acuario/FirmaLiquidacion";

export default async function FirmaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <FirmaLiquidacion token={token} />;
}
