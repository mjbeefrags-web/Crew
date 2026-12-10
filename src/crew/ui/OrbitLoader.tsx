/**
 * The loading mark: the badge's four-point star orbiting a small black hole
 * on the badge's oval, like the disk going round. Two nested elements swing
 * on x and y a quarter-cycle apart, which traces the ellipse (crew.css).
 */
export function OrbitLoader() {
  return (
    <span className="orbit-loader" aria-hidden="true">
      <span className="orbit-loader-hole" />
      <span className="orbit-loader-x">
        <span className="orbit-loader-y">
          <span className="star-mark" />
        </span>
      </span>
    </span>
  );
}
