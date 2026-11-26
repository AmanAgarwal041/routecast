import { fireEvent, render, screen } from '@testing-library/react';
import { ResizableSidebar } from './ResizableSidebar';

describe('ResizableSidebar', () => {
  beforeEach(() => localStorage.clear());

  it('resizes with the keyboard within its limits and remembers the width', () => {
    render(<ResizableSidebar side="left" label="Trip panel" storageKey="t.w" initial={380} min={320} max={400}>x</ResizableSidebar>);
    const handle = screen.getByRole('separator', { name: 'Resize trip panel' });
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(handle).toHaveAttribute('aria-valuenow', '396');
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(handle).toHaveAttribute('aria-valuenow', '400'); // clamped
    expect(screen.getByRole('complementary', { name: 'Trip panel' }).style.width).toBe('400px');
    expect(localStorage.getItem('t.w')).toBe('400');
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(handle).toHaveAttribute('aria-valuenow', '320');
  });

  it('grows towards the map on the right side too', () => {
    render(<ResizableSidebar side="right" label="Routes panel" storageKey="r.w" initial={300} min={280} max={480}>x</ResizableSidebar>);
    const handle = screen.getByRole('separator');
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(handle).toHaveAttribute('aria-valuenow', '316');
  });
});
