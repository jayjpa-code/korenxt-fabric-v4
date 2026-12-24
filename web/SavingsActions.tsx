import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import type { ISODateString } from '@astryxdesign/core/Calendar';
import { DateInput } from '@astryxdesign/core/DateInput';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Switch } from '@astryxdesign/core/Switch';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Button, Section } from '@mifos/kasturi';
import { request, RequestError } from './api';
import type { Account, SavingsAction } from './api';
import { matchesSavingsPosting } from './savings-confirmation';
import type { SavingsIntent } from './savings-confirmation';

const labels = { deposit: 'Deposit', withdrawal: 'Withdrawal' };
const paymentFields = [
  ['accountNumber', 'Account Number'],
  ['checkNumber', 'Cheque'],
  ['routingCode', 'Routing Code'],
  ['receiptNumber', 'Receipt Number'],
  ['bankNumber', 'Bank'],
] as const;
type PaymentField = typeof paymentFields[number][0];
type Template = {
  transactionDate: string | null;
  currency: string | null;
  paymentTypeOptions: { id: number; name: string }[];
};
type NativeResult = { resourceId: number | null; commandId: number | null };
type TemplateRead = { command: SavingsAction } & ({ data: Template; error?: never } | { data?: never; error: Error });
export type SavingsAttempt =
  | { stage: 'submitting' | 'unknown'; command: SavingsAction; requestReference?: string }
  | ({ stage: 'accepted'; command: SavingsAction; priorIds: number[]; expected: SavingsIntent; requestReference: string } & NativeResult);

function isoDate(value: string | null): ISODateString | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + 'T00:00:00Z');
  if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value) {
    return value as ISODateString;
  }
}

function asError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error('The request could not be completed.');
}

function rejected(error: unknown) {
  return error instanceof RequestError && [400, 401, 403, 404, 405, 422].includes(error.status);
}

function failureTitle(error: Error, fallback: string) {
  if (error instanceof RequestError && error.status === 403) return 'Access denied';
  if (error instanceof RequestError && error.status === 401) return 'Sign-in required';
  return fallback;
}

function NativeSavingsForm({ accountPath, command, template, businessDate, account, attempt, onAttempt, onRefresh, onCancel }: {
  accountPath: string;
  command: SavingsAction;
  template: Template;
  businessDate: ISODateString;
  account: Account;
  attempt?: SavingsAttempt;
  onAttempt: (attempt: SavingsAttempt | undefined) => void;
  onRefresh: () => void;
  onCancel: () => void;
}) {
  const [date, setDate] = useState<ISODateString | undefined>(businessDate);
  const [dateInvalid, setDateInvalid] = useState(false);
  const [amount, setAmount] = useState('0');
  const [payment, setPayment] = useState<string>();
  const [details, setDetails] = useState<Partial<Record<PaymentField, string>>>({});
  const [showDetails, setShowDetails] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<Error>();
  const submitting = useRef(false);
  const locked = Boolean(attempt);
  const pending = attempt?.stage === 'submitting';
  const currencyCode = template.currency ?? account.currency;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || submitting.current) return;
    const exactAmount = amount.trim();
    const paymentType = template.paymentTypeOptions.find(({ id }) => String(id) === payment);
    if (!date || dateInvalid || date < '2000-01-01' || date > businessDate) {
      setError(new Error('Choose a transaction date from 1 January 2000 through the bank business date.'));
      return;
    }
    if (!/^\d+(?:\.\d+)?$/.test(exactAmount) || !/[1-9]/.test(exactAmount)) {
      setError(new Error('Enter a positive amount using a decimal point and no grouping separators.'));
      return;
    }
    if (!paymentType) {
      setError(new Error('Select a payment type from the bank’s list.'));
      return;
    }
    if (showDetails && Object.values(details).some((value) => value.trim().length > 50)) {
      setError(new Error('Enter at most 50 characters for each payment detail.'));
      return;
    }
    if (note.trim().length > 1000) {
      setError(new Error('Enter at most 1,000 characters for notes.'));
      return;
    }
    if (!globalThis.crypto?.randomUUID) {
      setError(new Error('This browser cannot prepare a protected transaction request.'));
      return;
    }

    const optionalDetails = showDetails ? Object.fromEntries(
      paymentFields.flatMap(([key]) => {
        const value = details[key]?.trim();
        return value ? [[key, value]] : [];
      }),
    ) : {};
    if (!currencyCode || account.currency !== currencyCode) {
      setError(new Error('Check the native account and form currency before submitting.'));
      return;
    }
    const expected = {
      accountId: account.id,
      amount: exactAmount,
      currency: currencyCode,
      date,
      paymentTypeId: paymentType.id,
    };
    const idempotencyKey = globalThis.crypto.randomUUID();
    const priorIds = account.transactions?.map(({ id }) => id) ?? [];
    submitting.current = true;
    setError(undefined);
    onAttempt({ stage: 'submitting', command, requestReference: idempotencyKey });
    try {
      const result = await request<NativeResult>(`${accountPath}/transactions?command=${command}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          transactionDate: date, transactionAmount: exactAmount, paymentTypeId: paymentType.id,
          ...(note.trim() && { note: note.trim() }), ...optionalDetails,
        }),
      });
      if (result.resourceId != null || result.commandId != null) {
        onAttempt({ ...result, stage: 'accepted', command, priorIds, expected, requestReference: idempotencyKey });
      } else {
        onAttempt({ stage: 'unknown', command, requestReference: idempotencyKey });
      }
      onRefresh();
    } catch (reason) {
      if (rejected(reason)) {
        onAttempt(undefined);
        setError(asError(reason));
      } else {
        onAttempt({ stage: 'unknown', command, requestReference: idempotencyKey });
        onRefresh();
      }
    } finally {
      submitting.current = false;
    }
  }

  return <form onSubmit={submit} aria-busy={pending}>
    <VStack gap={4}>
      <FormLayout>
        <DateInput label="Transaction Date" value={date} onChange={setDate} min="2000-01-01" max={businessDate}
          onEntryErrorChange={(problem) => setDateInvalid(Boolean(problem))} format="system_date" isRequired
          isDisabled={locked} disabledMessage="This transaction is already submitted for processing." />
        <TextInput label="Transaction Amount" description={currencyCode}
          value={amount} onChange={setAmount} inputMode="decimal" isRequired isReadOnly={locked} />
        <Selector label="Payment Type" options={template.paymentTypeOptions.map(({ id, name }) => ({ value: String(id), label: name }))}
          value={payment} onChange={setPayment} isRequired isReadOnly={locked} />
        <Switch label="Show Payment Details" value={showDetails} onChange={(show) => {
          setShowDetails(show);
          if (!show) setDetails({});
        }} isDisabled={locked} />
        {showDetails && paymentFields.map(([key, label]) => <TextInput key={key}
          label={label} value={details[key] ?? ''} isReadOnly={locked}
          inputMode={key === 'accountNumber' || key === 'checkNumber' ? 'numeric' : undefined}
          onChange={(value) => setDetails((current) => ({ ...current, [key]: value }))} />)}
        <TextArea label="Notes" value={note} onChange={setNote} rows={2} isReadOnly={locked} />
      </FormLayout>
      {error && <Banner role="alert" status="error" title={failureTitle(error, 'Transaction rejected')}
        description={error.message} />}
      {(!locked || pending) && <HStack gap={2} wrap="wrap">
        {!locked && <Button type="button" label="Cancel" variant="secondary" onClick={onCancel} />}
        <Button type="submit" label="Submit" variant="primary" isLoading={pending} busyLabel="Submitting…" />
      </HStack>}
    </VStack>
  </form>;
}

export function SavingsActions({ accountPath, account, actions, command, attempt, onAttempt, onConfirmed, onSelect, onClose, onViewTransaction, refreshAccount, refreshing }: {
  accountPath: string;
  account: Account;
  actions: readonly SavingsAction[];
  command?: SavingsAction;
  attempt?: SavingsAttempt;
  onAttempt: (attempt: SavingsAttempt | undefined) => void;
  onConfirmed: () => void;
  onSelect: (action: SavingsAction) => void;
  onClose: () => void;
  onViewTransaction: (id: number) => void;
  refreshAccount: () => void;
  refreshing: boolean;
}) {
  const [templateRead, setTemplateRead] = useState<TemplateRead>();
  useEffect(() => {
    if (!command) return;
    const controller = new AbortController();
    request<Template>(`${accountPath}/transactions/template?command=${command}`, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setTemplateRead({ command, data }); },
      (reason) => { if (!controller.signal.aborted) setTemplateRead({ command, error: asError(reason) }); },
    );
    return () => controller.abort();
  }, [accountPath, command]);

  const nativeId = attempt?.stage === 'accepted' ? attempt.resourceId : null;
  const observed = nativeId != null && account.transactions?.some(({ id }) => id === nativeId);
  const posted = attempt?.stage === 'accepted' && nativeId != null && !attempt.priorIds.includes(nativeId)
    && matchesSavingsPosting(account, attempt.command, nativeId, attempt.expected);
  useEffect(() => {
    if (posted) onConfirmed();
  }, [posted, onConfirmed]);
  const formCommand = posted ? undefined : command;
  const currentTemplate = templateRead?.command === command ? templateRead : undefined;
  const template = currentTemplate?.data;
  const businessDate = isoDate(template?.transactionDate ?? null);
  const noPaymentOptions = template?.paymentTypeOptions.length === 0;
  const cannotOpenForm = Boolean(template && (!businessDate || noPaymentOptions));
  const checkAccount = <Button label="Check account" variant="secondary" onClick={refreshAccount} isLoading={refreshing}
    busyLabel="Checking account…" />;

  return <Section title="Savings transactions">
    <VStack gap={4}>
      {attempt?.stage === 'unknown' && <Banner role="alert" status="warning" title="Posting outcome unknown"
        description={attempt.requestReference
          ? `Reconcile the account activity before another submission. Request reference ${attempt.requestReference}.`
          : 'Check the account activity and reconcile the original request before making another submission.'}
        endContent={checkAccount} />}
      {attempt?.stage === 'accepted' && (posted
        ? <Banner role="status" status="success" title={`${labels[attempt.command]} confirmed`}
          description={`Native transaction ${nativeId} appears in the account activity.`}
          endContent={nativeId == null ? undefined : <Button label="View transaction" variant="secondary"
            onClick={() => onViewTransaction(nativeId)} />} />
        : <Banner role="status" status={observed ? 'warning' : 'info'}
          title={observed ? 'Native posting requires reconciliation' : 'Awaiting native posting confirmation'}
          description={observed
            ? `Transaction ${nativeId} does not match all confirmed request details. Reconcile before another submission.`
            : nativeId != null
              ? `Reference ${nativeId} is awaiting confirmation in the account activity.`
              : `Native command ${attempt.commandId} was accepted. Check its approval and account activity before submitting again.`}
          endContent={checkAccount} />)}
      {attempt?.stage === 'submitting' && !formCommand && <Text role="status">Submitting transaction…</Text>}
      {(!attempt || posted) && !command && <HStack gap={2} wrap="wrap">
        {actions.map((action) => <Button key={action} variant="secondary" label={action === 'deposit' ? 'Deposit' : 'Withdraw'}
          onClick={() => {
            onAttempt(undefined);
            setTemplateRead(undefined);
            onSelect(action);
          }} />)}
      </HStack>}
      {formCommand && (!attempt || attempt.stage === 'submitting') && <>
        <Text weight="semibold">{labels[formCommand]}</Text>
        {!currentTemplate && <Text role="status">Loading transaction options…</Text>}
        {currentTemplate?.error && <Banner role="alert" status="error"
          title={failureTitle(currentTemplate.error, 'Transaction options unavailable')} description={currentTemplate.error.message} />}
        {cannotOpenForm && <Banner role="alert" status="warning" title="Transaction setup unavailable"
          description={!businessDate ? 'The bank business date is unavailable.' : 'No payment types are available from the bank.'} />}
        {template && businessDate && !noPaymentOptions
          ? <NativeSavingsForm key={formCommand} accountPath={accountPath} command={formCommand} template={template} businessDate={businessDate}
            account={account} attempt={attempt} onAttempt={onAttempt} onRefresh={refreshAccount} onCancel={onClose} />
          : <Button label="Cancel" variant="secondary" onClick={onClose} />}
      </>}
    </VStack>
  </Section>;
}
