export function ColorSwatch({ color }: { color?: string }) {
  return (
    <span
      aria-hidden="true"
      className="block size-5 shrink-0 overflow-hidden rounded-md bg-[conic-gradient(#ddd_25%,white_0_50%,#ddd_0_75%,white_0)] bg-size-[8px_8px]"
    >
      <span
        className="block size-full rounded-[inherit] ring-1 ring-black/10 ring-inset"
        style={{ backgroundColor: color }}
      />
    </span>
  )
}
