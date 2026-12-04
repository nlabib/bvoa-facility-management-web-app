import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";

export function RoomActionsMenu({
  item,
  onEdit,
  onDelete,
}: {
  item: { name: string };
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isOpen = position !== null;

  useEffect(() => {
    if (!isOpen) return;

    function dismiss(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      if (!triggerRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) {
        setPosition(null);
      }
    }

    function dismissOnKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPosition(null);
    }

    function dismissOnScroll() {
      setPosition(null);
    }

    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismissOnKey);
    window.addEventListener("scroll", dismissOnScroll, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismissOnKey);
      window.removeEventListener("scroll", dismissOnScroll, true);
    };
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen || !menuRef.current) return;
    const bounds = menuRef.current.getBoundingClientRect();
    const triggerBounds = triggerRef.current?.getBoundingClientRect();
    const margin = 8;
    setPosition((current) => {
      if (!current || !triggerBounds) return current;
      const left = Math.max(
        margin,
        Math.min(current.left, window.innerWidth - bounds.width - margin),
      );
      const top =
        current.top + bounds.height > window.innerHeight - margin
          ? Math.max(margin, triggerBounds.top - bounds.height)
          : current.top;
      if (left === current.left && top === current.top) return current;
      return { top, left };
    });
  }, [isOpen]);

  function openMenu() {
    const bounds = triggerRef.current?.getBoundingClientRect();
    if (!bounds) return;
    setPosition({ top: bounds.bottom, left: bounds.right });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions for ${item.name}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => (isOpen ? setPosition(null) : openMenu())}
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-gray-700 hover:bg-gray-100"
      >
        <MoreVertical size={18} />
      </button>
      {isOpen &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            className="fixed z-[100] min-w-36 rounded-md border bg-white py-1 shadow-lg"
            style={{ top: position.top, left: position.left }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPosition(null);
                onEdit();
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
            >
              <Pencil size={16} />
              Edit
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setPosition(null);
                onDelete();
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50"
            >
              <Trash2 size={16} />
              Delete
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
