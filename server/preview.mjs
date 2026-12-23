import { ApiError } from './fineract.mjs';

export function createPreviewClient(profile) {
  const bankB = profile.id === 'fabric-demo-b';
  const clients = (bankB ? ['Nico Lim', 'Elena Tan'] : ['Maya Santos', 'Rafael Reyes', 'Sofia Cruz'])
    .map((displayName, index) => ({
      id: index + 1,
      displayName,
      accountNo: String(index + 1).padStart(9, '0'),
      officeName: bankB ? 'Quezon City Branch' : 'Manila Branch',
      status: 'Active',
    }));

  async function detail(id) {
    const client = clients.find(entry => entry.id === id);
    if (!client) throw new ApiError(404, 'This preview client is unavailable.');
    const savings = [{
      id: id * 10 + 1,
      accountNo: `SA-${1000 + id}`,
      productName: 'Everyday Savings',
      status: 'Active',
      balance: '12450.00',
      currency: 'PHP',
    }];
    const loans = id === 1 ? [{
      id: id * 10 + 2,
      accountNo: 'LN-1001',
      productName: 'Personal Loan',
      status: 'Active',
      balance: '18500.00',
      currency: 'PHP',
    }] : [];
    return { client, savings, loans };
  }

  return {
    async signIn() {
      return { name: 'Demo Staff', role: 'Customer Service Officer' };
    },
    async search(query) {
      const term = query.toLocaleLowerCase(profile.locale);
      return clients.filter(client => client.displayName.toLocaleLowerCase(profile.locale).includes(term));
    },
    detail,
    async account(id, kind, accountId) {
      const data = await detail(id);
      const match = data[kind].find(entry => entry.id === accountId);
      if (!match) throw new ApiError(404, 'This account is unavailable for the selected client.');
      return { account: kind === 'savings' ? { ...match, transactions: [
        { id: 1, date: '2026-12-15', type: 'Deposit', amount: '2450.00' },
        { id: 2, date: '2026-12-12', type: 'Deposit', amount: '10000.00' },
      ] } : match, kind };
    },
  };
}
