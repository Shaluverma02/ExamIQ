import React from 'react';

const PageHeader = ({
  actions,
  children,
}) => {
  if (!actions && !children) return null;

  return (
    <div className="d-flex flex-wrap align-items-center justify-content-end gap-2 mb-3">
      {children}
      {actions && (
        <div className="page-actions d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};

export default PageHeader;
