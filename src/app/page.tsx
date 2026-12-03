import { ThreeStorefront } from "@/components/ThreeStorefront";
import { getCatalogue } from "@/lib/catalogue";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { simOnlyPlans, refurbPhones } = await getCatalogue();
  return <ThreeStorefront simOnlyPlans={simOnlyPlans} refurbPhones={refurbPhones} />;
}
