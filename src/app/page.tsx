import { analyzeBivariate } from "@/lib/analytics/bivariate";
import { trainGaussianNBFromDataset } from "@/lib/analytics/classifier";
import {
  computeDatasetBayesContingency,
  fitDistributions,
} from "@/lib/analytics/probability";
import { analyzeAllUnivariate } from "@/lib/analytics/univariate";
import { loadDataset } from "@/lib/dataset-store";
import {
  DashboardClient,
  type DashboardInitialData,
} from "@/components/dashboard/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const dataset = await loadDataset();
  const univariate = analyzeAllUnivariate(dataset.rows);
  const bivariate = analyzeBivariate(dataset.rows);
  const distributions = fitDistributions(dataset.rows);
  const contingency = computeDatasetBayesContingency(dataset.rows);
  const { metrics: modelMetrics } = trainGaussianNBFromDataset(
    dataset.rows,
    2025
  );

  const initial: DashboardInitialData = {
    source: dataset.source,
    metadata: dataset.metadata,
    rows: dataset.rows,
    audit: dataset.audit,
    idempotency: dataset.idempotency,
    univariate,
    bivariate,
    distributions,
    contingency,
    modelMetrics,
  };

  return <DashboardClient initial={initial} />;
}
