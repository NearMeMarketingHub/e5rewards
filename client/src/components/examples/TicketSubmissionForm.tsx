import TicketSubmissionForm from '../TicketSubmissionForm';

export default function TicketSubmissionFormExample() {
  return (
    <div className="max-w-2xl">
      <TicketSubmissionForm onSubmit={(data) => console.log('Form submitted:', data)} />
    </div>
  );
}
