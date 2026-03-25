import AdminReviewPanel from '../AdminReviewPanel';

export default function AdminReviewPanelExample() {
  return (
    <div className="max-w-2xl">
      <AdminReviewPanel
        ticketId="1"
        customerName="John Smith"
        companyName="ABC Construction"
        yardage={125}
        submittedAt={new Date()}
        currentPoints={42000}
        currentTier={2}
        onApprove={(id, points, notes) => console.log('Approved:', { id, points, notes })}
        onReject={(id, notes) => console.log('Rejected:', { id, notes })}
      />
    </div>
  );
}
