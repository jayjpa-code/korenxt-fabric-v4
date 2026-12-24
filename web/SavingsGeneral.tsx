import type { SavingsGeneralRecord } from './api';
import { GeneralFields } from './GeneralFields';

export function SavingsGeneral({ record }: { record: SavingsGeneralRecord }) {
  const { currency, overview, details, performance, summary } = record;
  return <div className="fabric-savings-general">
    {overview && <GeneralFields heading="Account Overview" fields={overview} currency={currency} />}
    <div className="fabric-client-general">
      <div>
        <GeneralFields heading="Savings Details" fields={details} currency={currency} />
        {performance && <GeneralFields heading="Performance History" fields={performance} currency={currency} />}
      </div>
      <GeneralFields heading="Account Summary" fields={summary} currency={currency} />
    </div>
  </div>;
}
