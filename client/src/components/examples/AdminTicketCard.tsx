import { useState } from 'react';
import AdminTicketCard from '../AdminTicketCard';

export default function AdminTicketCardExample() {
  const [selected, setSelected] = useState('1');
  
  const tickets = [
    {
      id: '1',
      customerName: 'John Smith',
      companyName: 'ABC Construction',
      yardage: 125,
      submittedAt: new Date(),
      currentPoints: 42000,
      currentTier: 2,
    },
    {
      id: '2',
      customerName: 'Sarah Johnson',
      companyName: 'BuildPro LLC',
      yardage: 85,
      submittedAt: new Date(Date.now() - 86400000),
      currentPoints: 95000,
      currentTier: 4,
    },
  ];

  return (
    <div className="max-w-sm space-y-3">
      {tickets.map((ticket) => (
        <AdminTicketCard
          key={ticket.id}
          {...ticket}
          isSelected={selected === ticket.id}
          onClick={() => setSelected(ticket.id)}
        />
      ))}
    </div>
  );
}
