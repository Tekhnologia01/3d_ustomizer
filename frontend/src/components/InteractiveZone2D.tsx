import React, { useRef, useState, useEffect } from 'react';

type SetupZone = any; // type definition fallback

interface InteractiveZone2DProps {
    zone: SetupZone;
    globalIndex: number;
    isActive: boolean;
    onSelect: () => void;
    updateZone: (globalIndex: number, updates: Partial<SetupZone>) => void;
    onDelete: () => void;
    containerRef: React.RefObject<HTMLDivElement | null>;
    /** Called when the user starts dragging/resizing this zone */
    onDragStart?: () => void;
    /** Called when the user releases the pointer after dragging/resizing */
    onDragEnd?: () => void;
}

export default function InteractiveZone2D({
    zone,
    globalIndex,
    isActive,
    onSelect,
    updateZone,
    onDelete,
    containerRef,
    onDragStart,
    onDragEnd,
}: InteractiveZone2DProps) {
    const boxRef = useRef<HTMLDivElement>(null);

    // Keep an internal shadow copy of the zone so we can instantly update the UI 
    // at 120 fps without causing SetupPage to re-render the entire app on every pixel move.
    const [localZone, setLocalZone] = useState<SetupZone>(zone);

    // Sync external changes when not actively dragging
    useEffect(() => {
        if (!actionRef.current.type) {
            setLocalZone(zone);
        }
    }, [zone]);

    // Action state

    const actionRef = useRef<{
        type: 'move' | 'resize' | 'rotate' | null;
        corner?: string;
        startX: number;
        startY: number;
        startZone: SetupZone;
    }>({
        type: null,
        startX: 0,
        startY: 0,
        startZone: { ...localZone },
    });

    const onPointerDown = (e: React.PointerEvent, type: 'move' | 'resize' | 'rotate', corner?: string) => {
        e.stopPropagation();
        e.preventDefault();
        onSelect();

        if (!containerRef.current) return;

        // Capture pointer to track outside window
        (e.target as HTMLElement).setPointerCapture(e.pointerId);

        actionRef.current = {
            type,
            corner,
            startX: e.clientX,
            startY: e.clientY,
            startZone: { ...localZone },
        };

        // Notify parent that a drag is starting so it can pause 3D rebuilds
        onDragStart?.();
    };

    const onPointerMove = (e: React.PointerEvent) => {
        const action = actionRef.current;
        if (!action.type || !containerRef.current || !boxRef.current) return;

        e.stopPropagation();
        e.preventDefault();

        const rect = containerRef.current.getBoundingClientRect();
        const pctX = ((e.clientX - action.startX) / rect.width) * 100;
        const pctY = ((e.clientY - action.startY) / rect.height) * 100;
        const sz = action.startZone;

        if (action.type === 'move') {
            setLocalZone((prev: any) => ({
                ...prev,
                x: Math.max(0, Math.min(100 - sz.w, sz.x + pctX)),
                y: Math.max(0, Math.min(100 - sz.h, sz.y + pctY)),
            }));
        } else if (action.type === 'resize') {
            // Simplistic resize (un-rotated coordinate space relative to container for speed)
            // A fully rigorous rotated resize requires rotating the drag vector by -angle
            let newX = sz.x;
            let newY = sz.y;
            let newW = sz.w;
            let newH = sz.h;

            const rad = (sz.angle || 0) * (Math.PI / 180);
            const cos = Math.cos(-rad);
            const sin = Math.sin(-rad);

            // Rotate the delta mouse movement to match the box's local coordinate system
            const localPctX = pctX * cos - pctY * sin;
            const localPctY = pctX * sin + pctY * cos;

            if (action.corner?.includes('w')) {
                newW = Math.max(2, sz.w - localPctX);
                newX = sz.x + (sz.w - newW);
            }
            if (action.corner?.includes('e')) {
                newW = Math.max(2, sz.w + localPctX);
            }
            if (action.corner?.includes('n')) {
                newH = Math.max(2, sz.h - localPctY);
                newY = sz.y + (sz.h - newH);
            }
            if (action.corner?.includes('s')) {
                newH = Math.max(2, sz.h + localPctY);
            }

            // Constrain inside container (rough)
            newW = Math.min(100, newW);
            newH = Math.min(100, newH);

            setLocalZone((prev: any) => ({ ...prev, x: newX, y: newY, w: newW, h: newH }));
        } else if (action.type === 'rotate') {
            // Find center of box in pixel coordinates 
            const boxRect = boxRef.current.getBoundingClientRect();
            const centerX = boxRect.left + boxRect.width / 2;
            const centerY = boxRect.top + boxRect.height / 2;

            const angle = Math.atan2(e.clientY - centerY, e.clientX - centerX) * (180 / Math.PI);
            // Offset by 90 deg because the rotation handle is at the TOP (which is -90 deg from standard cartesian right)
            let adjustedAngle = angle + 90;
            // Snap to 45 deg intervals if Shift is held (optional, useful!)
            if (e.shiftKey) {
                adjustedAngle = Math.round(adjustedAngle / 45) * 45;
            }

            setLocalZone((prev: any) => ({ ...prev, angle: adjustedAngle }));
        }
    };

    const onPointerUp = (e: React.PointerEvent) => {
        if (actionRef.current.type) {
            e.stopPropagation();
            try {
                (e.target as HTMLElement).releasePointerCapture(e.pointerId);
            } catch (err) { }

            // Only now do we update the heavy global state, letting the 3D model finally rebuild
            updateZone(globalIndex, localZone);

            actionRef.current.type = null;
            // Notify parent drag is finished — 3D preview can now rebuild
            onDragEnd?.();
        }
    };

    const c = isActive ? '#0D6E63' : 'rgba(13,110,99,0.3)';
    const handleStyle: React.CSSProperties = {
        position: 'absolute',
        width: 10,
        height: 10,
        background: '#fff',
        border: `2px solid ${c}`,
        borderRadius: '50%',
        zIndex: 100,
    };

    return (
        <div
            ref={boxRef}
            style={{
                position: 'absolute',
                left: `${localZone.x}%`,
                top: `${localZone.y}%`,
                width: `${localZone.w}%`,
                height: `${localZone.h}%`,
                transform: `rotate(${localZone.angle || 0}deg)`,
                background: isActive ? 'rgba(13,110,99,0.15)' : 'rgba(13,110,99,0.06)',
                border: `1.5px solid ${c}`,
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                cursor: 'move',
                pointerEvents: 'auto',
                zIndex: isActive ? 50 : 10,
            }}
            onPointerDown={(e) => onPointerDown(e, 'move')}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
        >
            {isActive && (
                <>
                    {/* Delete button */}
                    <button
                        type="button"
                        onPointerDown={e => { e.stopPropagation(); }}
                        onMouseDown={e => { e.stopPropagation(); }}
                        onClick={(e) => { e.stopPropagation(); onDelete(); }}
                        style={{
                            position: 'absolute',
                            top: -12,
                            right: -12,
                            width: 24,
                            height: 24,
                            background: 'rgba(217,45,32,0.95)',
                            border: 'none',
                            borderRadius: '50%',
                            color: '#fff',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 14,
                            fontWeight: 'bold',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                            zIndex: 102,
                        }}
                        title="Delete zone"
                    >
                        ✕
                    </button>
                    {/* Rotate Handle */}
                    <div
                        style={{
                            position: 'absolute',
                            top: -30,
                            left: '50%',
                            transform: 'translateX(-50%)',
                            width: 12,
                            height: 12,
                            background: '#fff',
                            border: `2.5px solid ${c}`,
                            borderRadius: '50%',
                            cursor: 'crosshair',
                            zIndex: 101,
                        }}
                        onPointerDown={(e) => onPointerDown(e, 'rotate')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    >
                        {/* Stem connecting rotation handle to box */}
                        <div style={{
                            position: 'absolute',
                            top: 10,
                            left: '50%',
                            transform: 'translateX(-50%)',
                            width: 1.5,
                            height: 18,
                            background: c,
                            zIndex: -1
                        }} />
                    </div>

                    {/* Corners for Resize */}
                    <div
                        style={{ ...handleStyle, top: -5, left: -5, cursor: 'nwse-resize' }}
                        onPointerDown={(e) => onPointerDown(e, 'resize', 'nw')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    />
                    <div
                        style={{ ...handleStyle, top: -5, right: -5, cursor: 'nesw-resize' }}
                        onPointerDown={(e) => onPointerDown(e, 'resize', 'ne')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    />
                    <div
                        style={{ ...handleStyle, bottom: -5, left: -5, cursor: 'nesw-resize' }}
                        onPointerDown={(e) => onPointerDown(e, 'resize', 'sw')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    />
                    <div
                        style={{ ...handleStyle, bottom: -5, right: -5, cursor: 'nwse-resize' }}
                        onPointerDown={(e) => onPointerDown(e, 'resize', 'se')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    />

                    {/* Edges for Resize */}
                    <div
                        style={{ position: 'absolute', top: -3, left: '10%', right: '10%', height: 6, cursor: 'ns-resize' }}
                        onPointerDown={(e) => onPointerDown(e, 'resize', 'n')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    />
                    <div
                        style={{ position: 'absolute', bottom: -3, left: '10%', right: '10%', height: 6, cursor: 'ns-resize' }}
                        onPointerDown={(e) => onPointerDown(e, 'resize', 's')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    />
                    <div
                        style={{ position: 'absolute', top: '10%', bottom: '10%', left: -3, width: 6, cursor: 'ew-resize' }}
                        onPointerDown={(e) => onPointerDown(e, 'resize', 'w')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    />
                    <div
                        style={{ position: 'absolute', top: '10%', bottom: '10%', right: -3, width: 6, cursor: 'ew-resize' }}
                        onPointerDown={(e) => onPointerDown(e, 'resize', 'e')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    />

                    {/* Live zone-name badge */}
                    <div
                        className="iz-live-name"
                        aria-hidden="true"
                        style={{
                            position: 'absolute',
                            top: -30,
                            left: '50%',
                            transform: 'translateX(-50%)',
                            width: 12,
                            height: 12,
                            background: c,
                            border: `2.5px solid ${c}`,
                            borderRadius: '50%',
                            color: '#fff',
                            zIndex: 101,
                        }}
                        onPointerDown={(e) => onPointerDown(e, 'rotate')}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    >
                        {String(localZone.name || '').trim() || 'Unnamed view'}
                    </div>
                </>
            )}
        </div>
    );
}
