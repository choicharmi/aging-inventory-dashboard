'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface StatusOption {
  key: string;
  label: string;
  subLabel?: string;
  count: number;
  bgColor: string;
  textColor: string;
  borderColor: string;
}

interface StatusFilterProps {
  options: StatusOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  showSelectAll?: boolean;
  className?: string;
}

export function StatusFilter({
  options,
  selected,
  onChange,
  showSelectAll = true,
  className,
}: StatusFilterProps) {
  const allSelected = options.every((opt) => selected.includes(opt.key));
  const noneSelected = selected.length === 0;

  const handleToggle = (key: string) => {
    if (selected.includes(key)) {
      onChange(selected.filter((k) => k !== key));
    } else {
      onChange([...selected, key]);
    }
  };

  const handleSelectAll = () => {
    if (allSelected) {
      onChange([]);
    } else {
      onChange(options.map((opt) => opt.key));
    }
  };

  return (
    <div className={cn('space-y-3', className)}>
      {showSelectAll && (
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-600">상태 필터</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSelectAll}
            className="text-xs"
          >
            {allSelected ? '전체 해제' : '전체 선택'}
          </Button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {options.map((option) => {
          const isChecked = selected.includes(option.key);
          return (
            <Card
              key={option.key}
              className={cn(
                'cursor-pointer transition-all',
                isChecked ? option.bgColor : 'bg-gray-50',
                isChecked ? option.borderColor : 'border-gray-200',
                'hover:shadow-md'
              )}
              onClick={() => handleToggle(option.key)}
            >
              <CardHeader className="pb-2 pt-3 px-4">
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={() => handleToggle(option.key)}
                    onClick={(e) => e.stopPropagation()}
                    className={cn(
                      isChecked && 'data-[state=checked]:bg-current',
                      isChecked ? option.textColor : 'text-gray-400'
                    )}
                  />
                  <CardTitle
                    className={cn(
                      'text-sm font-medium',
                      isChecked ? option.textColor : 'text-gray-500'
                    )}
                  >
                    {option.label}
                  </CardTitle>
                </div>
                {option.subLabel && (
                  <p className="text-xs text-gray-500 ml-6">{option.subLabel}</p>
                )}
              </CardHeader>
              <CardContent className="pb-3 px-4">
                <span
                  className={cn(
                    'text-2xl font-bold',
                    isChecked ? option.textColor : 'text-gray-400'
                  )}
                >
                  {option.count}
                </span>
                <span className="ml-1 text-gray-500">개</span>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {noneSelected && (
        <p className="text-sm text-amber-600 text-center py-2">
          ⚠️ 최소 하나의 상태를 선택해주세요
        </p>
      )}
    </div>
  );
}
