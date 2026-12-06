import { ToastService } from './toast.service';

describe('ToastService', () => {
  let toast: ToastService;
  const summaries = () => toast.messages().map(m => m.summary);

  beforeEach(() => {
    jasmine.clock().install();
    toast = new ToastService();
  });

  afterEach(() => jasmine.clock().uninstall());

  it('queues toasts in the order added, each with its own id, severity and detail', () => {
    toast.add({ severity: 'success', summary: 'Saved' });
    toast.add({ severity: 'error', summary: 'Failed', detail: 'Joint required' });
    const [a, b] = toast.messages();
    expect(summaries()).toEqual(['Saved', 'Failed']);
    expect(a.id).not.toBe(b.id);
    expect(b.severity).toBe('error');
    expect(b.detail).toBe('Joint required');
    expect(a.detail).toBeUndefined();
  });

  it('a toast goes away by itself after 3 seconds', () => {
    toast.add({ severity: 'info', summary: 'Hello' });
    jasmine.clock().tick(2999);
    expect(summaries()).toEqual(['Hello']);
    jasmine.clock().tick(1);
    expect(summaries()).toEqual([]);
  });

  it('life sets how long a toast stays; each toast leaves on its own time', () => {
    toast.add({ severity: 'info', summary: 'Short' });
    toast.add({ severity: 'warn', summary: 'Long', life: 8000 });
    jasmine.clock().tick(3000);
    expect(summaries()).toEqual(['Long']);
    jasmine.clock().tick(5000);
    expect(summaries()).toEqual([]);
  });

  it('dismiss removes only that toast; an unknown or already gone id changes nothing', () => {
    toast.add({ severity: 'info', summary: 'One' });
    toast.add({ severity: 'info', summary: 'Two' });
    const first = toast.messages()[0].id;
    toast.dismiss(first);
    expect(summaries()).toEqual(['Two']);
    toast.dismiss(first);
    toast.dismiss(999);
    expect(summaries()).toEqual(['Two']);
    /* the timer of a dismissed toast firing later does no harm */
    jasmine.clock().tick(3000);
    expect(summaries()).toEqual([]);
  });
});
