import { Banner } from '@astryxdesign/core/Banner';
import type { AccountGeneralField, SavingsTransactionRecord } from './api';
import { GeneralFields } from './GeneralFields';

export function SavingsTransactionDetails({ record }: { record: SavingsTransactionRecord }) {
  const fields: AccountGeneralField[] = [
    { label: 'Id', value: String(record.id), format: 'identifier' },
    { label: 'Transaction Type', value: record.transactionType, format: 'text' },
    { label: 'Transaction Date', value: record.date, format: 'date' },
    { label: 'Currency', value: record.currencyLabel, format: 'text' },
    { label: 'Amount', value: record.amount, format: 'money' },
  ];
  if (record.note) fields.push({ label: 'Note', value: record.note, format: 'text' });
  if (record.runningBalance != null) {
    fields.push({ label: 'Running Balance', value: record.runningBalance, format: 'money' });
  }
  const payment = record.paymentDetails;
  if (payment?.paymentType) fields.push({ label: 'Payment Type', value: payment.paymentType, format: 'text' });
  const paymentFields: AccountGeneralField[] = payment ? [
    { label: 'Account No', value: payment.accountNumber, format: 'text' },
    { label: 'Cheque Number', value: payment.checkNumber, format: 'text' },
    { label: 'Routing Code', value: payment.routingCode, format: 'text' },
    { label: 'Receipt No', value: payment.receiptNumber, format: 'text' },
    { label: 'Bank No', value: payment.bankNumber, format: 'text' },
  ] : [];
  const visiblePaymentFields = paymentFields.filter(field => field.value != null);
  return <div className="fabric-account-general">
    {(record.reversed || record.reversal) && <Banner status="warning"
      title={record.reversed ? 'Reversed transaction' : 'Reversal transaction'} />}
    <GeneralFields heading="Transaction details" fields={fields} currency={record.currency} />
    {visiblePaymentFields.length > 0 && <GeneralFields heading="Payment Details" fields={visiblePaymentFields}
      currency={record.currency} />}
  </div>;
}
