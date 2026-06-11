import React from 'react';
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ColorPicker } from './ColorPicker';
import { FormulaEditor } from './FormulaEditor';
import type { ItemVariable, ShapeType, AlternateInfo } from '../../stores/useProjectStore';

interface CountPropertiesProps {
    getValue: (key: string, fallback?: unknown) => unknown;
    updateValue: (key: string, value: unknown) => void;
    currentQty: number;
}

const SHAPE_OPTIONS: { value: ShapeType; label: string; short: string }[] = [
    { value: 'receptacle', label: 'Duplex Receptacle', short: 'DUP' },
    { value: 'quad', label: 'Quad Receptacle', short: 'QUAD' },
    { value: 'switch', label: 'Switch', short: 'SW' },
    { value: 'light', label: 'Light Fixture', short: 'LT' },
    { value: 'panel', label: 'Panel', short: 'PNL' },
    { value: 'junction', label: 'Junction Box', short: 'JB' },
    { value: 'data', label: 'Data Drop', short: 'DATA' },
    { value: 'fan', label: 'Fan', short: 'FAN' },
    { value: 'floorbox', label: 'Floor Box', short: 'FB' },
    { value: 'circle', label: 'Circle', short: 'O' },
    { value: 'square', label: 'Square', short: 'SQ' },
    { value: 'triangle', label: 'Triangle', short: 'TRI' },
];

export const CountProperties: React.FC<CountPropertiesProps> = ({
    getValue,
    updateValue,
    currentQty,
}) => {
    return (
        <div className="space-y-6">
            {/* Name */}
            <div className="space-y-2">
                <Label>Name</Label>
                <Input
                    value={getValue('name', '') as string}
                    onChange={(e) => updateValue('name', e.target.value)}
                    className="h-8"
                />
            </div>

            {/* Group */}
            <div className="space-y-2">
                <Label>Group</Label>
                <Input
                    value={getValue('group', '') as string}
                    onChange={(e) => updateValue('group', e.target.value)}
                    className="h-8"
                    placeholder="Ungrouped"
                />
            </div>

            {/* Unit & Price */}
            <div className="grid grid-cols-2 gap-2">
                <div className="space-y-2">
                    <Label>Unit</Label>
                    <Input
                        value={getValue('unit', 'ea') as string}
                        onChange={(e) => updateValue('unit', e.target.value)}
                        className="h-8"
                        placeholder="ea"
                    />
                </div>
                <div className="space-y-2">
                    <Label>Unit Price ($)</Label>
                    <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={getValue('unitCost', 0) as number}
                        onChange={(e) => updateValue('unitCost', parseFloat(e.target.value))}
                        className="h-8"
                    />
                </div>
            </div>

            {/* Color */}
            <div className="space-y-2">
                <Label>Color</Label>
                <ColorPicker
                    value={getValue('color', '#3b82f6') as string}
                    onChange={(c) => updateValue('color', c)}
                />
            </div>

            {/* Shape */}
            <div className="space-y-2">
                <Label>Symbol</Label>
                <div className="grid grid-cols-2 gap-1.5">
                    {SHAPE_OPTIONS.map(shape => (
                        <Button
                            key={shape.value}
                            variant={getValue('shape') === shape.value ? "default" : "outline"}
                            size="sm"
                            onClick={() => updateValue('shape', shape.value)}
                            className="h-8 justify-start gap-2 px-2 text-xs"
                            title={shape.label}
                        >
                            <span className="w-9 rounded-sm border border-current/30 px-1 py-0.5 text-[10px] font-semibold leading-none">
                                {shape.short}
                            </span>
                            <span className="truncate">{shape.label}</span>
                        </Button>
                    ))}
                </div>
            </div>

            {/* Alternate toggle */}
            <div className="space-y-3 pt-2 border-t border-border">
                <div className="flex items-center justify-between">
                    <Label className="text-sm font-medium">Mark as Alternate</Label>
                    <Switch
                        checked={!!(getValue('alternate', null) as AlternateInfo | null)?.isAlternate}
                        onCheckedChange={(checked) => {
                            if (checked) {
                                updateValue('alternate', {
                                    isAlternate: true,
                                    name: (getValue('alternate', null) as AlternateInfo | null)?.name || '',
                                    type: (getValue('alternate', null) as AlternateInfo | null)?.type || 'add',
                                } satisfies AlternateInfo);
                            } else {
                                updateValue('alternate', undefined);
                            }
                        }}
                    />
                </div>

                {!!(getValue('alternate', null) as AlternateInfo | null)?.isAlternate && (
                    <div className="space-y-3 pl-2 border-l-2 border-primary/30">
                        <div className="space-y-1.5">
                            <Label className="text-xs text-muted-foreground">Alternate Name</Label>
                            <Input
                                value={(getValue('alternate', null) as AlternateInfo | null)?.name || ''}
                                onChange={(e) => {
                                    const cur = (getValue('alternate', null) as AlternateInfo | null) ?? { isAlternate: true as const, name: '', type: 'add' as const };
                                    updateValue('alternate', { ...cur, name: e.target.value });
                                }}
                                className="h-7 text-sm"
                                placeholder="e.g. Alt 01 — VAV hookup"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs text-muted-foreground">Type</Label>
                            <div className="flex gap-2">
                                {(['add', 'deduct'] as const).map((t) => (
                                    <Button
                                        key={t}
                                        size="sm"
                                        variant={(getValue('alternate', null) as AlternateInfo | null)?.type === t ? 'default' : 'outline'}
                                        className="h-7 text-xs flex-1"
                                        onClick={() => {
                                            const cur = (getValue('alternate', null) as AlternateInfo | null) ?? { isAlternate: true as const, name: '', type: 'add' as const };
                                            updateValue('alternate', { ...cur, type: t });
                                        }}
                                    >
                                        {t === 'add' ? 'Add' : 'Deduct'}
                                    </Button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Formula Editor */}
            <div className="space-y-2 pt-2">
                <FormulaEditor
                    formula={getValue('formula', '') as string}
                    variables={getValue('variables', []) as ItemVariable[]}
                    currentQty={currentQty}
                    unit={getValue('unit', 'ea') as string}
                    onChange={(f) => updateValue('formula', f)}
                />
            </div>
        </div>
    );
};
