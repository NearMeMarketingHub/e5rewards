import SubmissionHistoryTable from '../SubmissionHistoryTable';

export default function SubmissionHistoryTableExample() {
  const mockSubmissions = [
    {
      id: '1',
      date: new Date('2024-11-10'),
      yardage: 120,
      points: 120,
      status: 'approved' as const,
    },
    {
      id: '2',
      date: new Date('2024-11-05'),
      yardage: 85,
      points: 85,
      status: 'approved' as const,
    },
    {
      id: '3',
      date: new Date('2024-11-01'),
      yardage: 50,
      points: 0,
      status: 'pending' as const,
    },
  ];

  return <SubmissionHistoryTable submissions={mockSubmissions} />;
}
