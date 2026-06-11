import React from 'react';
import { cn } from "@/lib/utils";
import { Palette } from 'lucide-react';

interface ColorPickerProps {
    value: string;
    onChange: (color: string) => void;
}

const COLORS = [
    '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16',
    '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9',
    '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef',
    '#ec4899', '#f43f5e', '#a3e635',
];

export const ColorPicker: React.FC<ColorPickerProps> = ({ value, onChange }) => {
    const isPreset = COLORS.includes(value);

    return (
        <div className="space-y-2">
            <div className="grid grid-cols-6 gap-1.5">
                {COLORS.map(c => (
                    <button
                        key={c}
                        className={cn(
                            "h-8 w-8 rounded-md border transition-transform hover:scale-110",
                            value === c ? "ring-2 ring-primary ring-offset-2 ring-offset-background border-transparent" : "border-muted"
                        )}
                        style={{ backgroundColor: c }}
                        onClick={() => onChange(c)}
                    />
                ))}
            </div>
            <div className="flex items-center gap-2">
                <label
                    className={cn(
                        "relative h-7 px-2 rounded-md border text-xs flex items-center gap-1.5 transition-colors cursor-pointer overflow-hidden",
                        !isPreset
                            ? "ring-2 ring-primary ring-offset-1 ring-offset-background border-primary bg-primary/10"
                            : "border-muted hover:bg-muted"
                    )}
                >
                    <Palette size={12} />
                    Custom
                    {!isPreset && (
                        <span className="inline-block h-3.5 w-3.5 rounded-sm border border-muted" style={{ backgroundColor: value }} />
                    )}
                    <input
                        type="color"
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        aria-label="Custom color"
                    />
                </label>
            </div>
        </div>
    );
};

export { COLORS };
