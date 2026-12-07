export default function Loading() {
  return (
    <div className="fv-loading-stage" role="status" aria-label="Sayfa yükleniyor">
      <div className="fv-loading-inner">
        <div className="fv-loading-mast">
          <div className="fv-loading-line fv-loading-line--title" />
          <div className="fv-loading-line fv-loading-line--sub" />
        </div>
        <div className="fv-loading-grid">
          <div className="fv-loading-cell" />
          <div className="fv-loading-cell" />
          <div className="fv-loading-cell" />
        </div>
      </div>
    </div>
  );
}
