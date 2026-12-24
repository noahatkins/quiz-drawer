/** Two cards in an open drawer. The drawer takes the text color, so it works on light and dark. */
export function Logo({size = 28}: {size?: number}) {
  return (
    <svg width={size} height={size} viewBox="8 8 48 48" aria-hidden="true">
      <path fill="#15803d" d="M20 8h28v24H20z" />
      <path fill="#22c55e" d="M12 16h28v16H12z" />
      <path fill="currentColor" fillRule="evenodd" d="M8 32h48v24H8zM24 40v8h16v-8z" />
    </svg>
  );
}
