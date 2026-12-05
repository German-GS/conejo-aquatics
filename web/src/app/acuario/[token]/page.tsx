import { PortalAcuario } from "@/components/acuario/PortalAcuario";

export default async function AcuarioPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PortalAcuario token={token} />;
}
