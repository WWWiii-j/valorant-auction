import { Fragment } from 'react';
import { cn } from '../lib/format';

interface TabularNumberProps {
  value: string | number;
  className?: string;
}

export function TabularNumber({ value, className }: TabularNumberProps) {
  return (
    <span className={cn('tabular-nums', className)}>
      {Array.from(String(value)).map((char, index) =>
        char >= '0' && char <= '9' ? (
          <span key={index} className="tnum-digit">{char}</span>
        ) : (
          <Fragment key={index}>{char}</Fragment>
        ),
      )}
    </span>
  );
}
