import moveMilesSvg from "../../docs/movemiles.svg?url";

type MoveMarksIconProps = {
  size?: number;
  className?: string;
};

export default function MoveMarksIcon({ size = 18, className = "" }: MoveMarksIconProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 align-[-0.15em] ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: "currentColor",
        mask: `url("${moveMilesSvg}") center / contain no-repeat`,
        WebkitMask: `url("${moveMilesSvg}") center / contain no-repeat`,
      }}
    />
  );
}
