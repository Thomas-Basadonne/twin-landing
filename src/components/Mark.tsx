/** Twin mark: a sheet above the glass line and its twin below it, offset like a reflection. */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
      <path d="M7 4h15l3 9H10z" fill="currentColor" />
      <path d="M2 16h28" stroke="currentColor" strokeWidth="1.2" opacity="0.5" />
      <path d="M10 19h15l-3 9H7z" fill="none" stroke="#ff5b1f" strokeWidth="1.8" />
    </svg>
  );
}
