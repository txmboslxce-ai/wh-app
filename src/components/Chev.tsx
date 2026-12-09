export default function Chev({ shut, size = 13 }: { shut?: boolean; size?: number }) {
  return (
    <svg aria-hidden="true" className={'chev' + (shut ? ' shut' : '')} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
  );
}
