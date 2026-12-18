import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialogModule } from '@angular/material/dialog';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSortModule } from '@angular/material/sort';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { signal, WritableSignal, Component, Type } from '@angular/core';
import { of } from 'rxjs';
import { DmpTableComponent } from './dmp-table.component';
import { ConfigurationService } from 'oarng';
import { CredentialsService } from '../../../services/credentials.service';
import { DashboardService } from '../../../services/dashboard.service';
import { DataService } from '../../../services/data.service';
import { Widget, Dmp } from '../../../models/dashboard';
import { MatIconModule } from '@angular/material/icon'; // Add this

// Mock component for testing
@Component({
  template: '<div>Mock Content</div>'
})
class MockContentComponent {}

describe('DmpTableComponent', () => {
  let component: DmpTableComponent;
  let fixture: ComponentFixture<DmpTableComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    TestBed.resetTestingModule();

    await TestBed.configureTestingModule({
      declarations: [DmpTableComponent, MockContentComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        MatSnackBarModule,
        MatDialogModule,
        MatTableModule,
        MatPaginatorModule,
        MatSortModule,
        NoopAnimationsModule,
        MatIconModule
      ],
      providers: [
        {
          provide: ConfigurationService,
          useValue: {
            getConfig: jest.fn().mockReturnValue({})
          }
        },
        {
          provide: CredentialsService,
          useValue: {
            token: signal('mock-token'),
            userId: signal('testUser')
          }
        },
        {
          provide: DashboardService,
          useValue: {}
        },
        {
          provide: DataService,
          useValue: {
            dmps: signal([]),
            myDmps: signal([]),
            getDmps: jest.fn().mockReturnValue(of([])),
            setDmps: jest.fn(),
            resolveApiUrl: jest.fn().mockReturnValue('http://mock-api/'),
            dmpUI: 'http://mock-dmp-ui/'
          }
        }
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DmpTableComponent);
    component = fixture.componentInstance;
    
    // Set the required widget input
    const mockWidget: Widget = {
      id: 1,
      label: 'Test DMP Widget',
      content: MockContentComponent as Type<unknown>,
      rows: 2
    };
    
    fixture.componentRef.setInput('widget', mockWidget);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shareRecords navigates to /share-my-records with type=DMP', () => {
    const router = TestBed.inject(Router);
    const spy = jest.spyOn(router, 'navigate').mockResolvedValue(true);
    component.shareRecords();
    expect(spy).toHaveBeenCalledWith(['/share-my-records'], { queryParams: { type: 'DMP' } });
  });

  const mockDmp = (id: string, modifiedDate: Date): Dmp => ({
    id,
    name: `DMP ${id}`,
    owner: 'testUser',
    primaryContact: 'John Doe',
    modifiedDate,
    organizationUnit: 'Test Org',
    type: 'research',
    status: 'active',
    hasPublication: false,
    keywords: []
  });

  it('length reflects myDmps() count, not dmps() count', () => {
    const dataService = TestBed.inject(DataService) as any;
    (dataService.myDmps as WritableSignal<Dmp[]>).set([mockDmp('1', new Date())]);
    fixture.detectChanges();
    expect(component.length()).toBe(1);
  });

  it('length is 0 when myDmps() is empty', () => {
    expect(component.length()).toBe(0);
  });

  // Clicking the status tag should land where clicking the name lands; it was
  // the only cell in the row that was not a link.
  it('links the status tag to the same place as the name', () => {
    const dataService = TestBed.inject(DataService) as any;
    (dataService.myDmps as WritableSignal<Dmp[]>).set([mockDmp('dmp-1', new Date())]);
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll('td a');
    const chipLink = Array.from(links).find((a: any) => a.querySelector('.status-chip')) as HTMLAnchorElement;
    const nameLink = Array.from(links).find((a: any) => !a.querySelector('.status-chip')) as HTMLAnchorElement;

    expect(chipLink).toBeTruthy();
    expect(nameLink).toBeTruthy();
    expect(chipLink.getAttribute('href')).toBe(nameLink.getAttribute('href'));
    expect(chipLink.getAttribute('target')).toBe('_blank');
    expect(chipLink.getAttribute('aria-label')).toContain('DMP dmp-1');
  });

  it('dataSource.data is populated from myDmps()', () => {
    const dataService = TestBed.inject(DataService) as any;
    const records = [
      mockDmp('dmp-1', new Date('2025-06-01')),
      mockDmp('dmp-2', new Date('2024-01-01'))
    ];
    (dataService.myDmps as WritableSignal<Dmp[]>).set(records);
    fixture.detectChanges();
    expect(component.dataSource.data).toEqual(records);
  });

  it('dataSource.data preserves the order from myDmps() (newest-first)', () => {
    const dataService = TestBed.inject(DataService) as any;
    const newer = mockDmp('dmp-new', new Date('2025-01-01'));
    const older = mockDmp('dmp-old', new Date('2023-01-01'));
    (dataService.myDmps as WritableSignal<Dmp[]>).set([newer, older]);
    fixture.detectChanges();
    expect(component.dataSource.data[0].id).toBe('dmp-new');
    expect(component.dataSource.data[1].id).toBe('dmp-old');
  });

  // Rendered rather than called directly: the states other than edit and
  // published used to reach the row with no colour class, and .status-chip
  // paints white text on no background, so the badge was invisible.
  describe('status badge', () => {
    const badgeFor = (status: string): HTMLElement => {
      const dataService = TestBed.inject(DataService) as any;
      (dataService.myDmps as WritableSignal<Dmp[]>)
        .set([{ ...mockDmp('dmp-1', new Date()), status }]);
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('td span.status-chip');
    };

    const CASES: [string, string, string][] = [
      ['edit', 'status-warning', 'Edit'],
      ['ready', 'status-warning', 'Ready'],
      ['processing', 'status-neutral', 'Processing'],
      ['submitted', 'status-neutral', 'Submitted'],
      ['accepted', 'status-neutral', 'Accepted'],
      ['in press', 'status-neutral', 'In Press'],
      ['published', 'status-success', 'Published'],
      ['unwell', 'status-attention', 'Unwell'],
    ];

    for (const [status, cls, text] of CASES) {
      it(`renders "${status}" as a ${cls} badge reading ${text}`, () => {
        const badge = badgeFor(status);
        expect(badge).toBeTruthy();
        expect(badge.classList.contains(cls)).toBe(true);
        expect(badge.textContent!.trim()).toBe(text);
      });
    }

    it('never leaves a badge with only the colourless base class', () => {
      for (const [status] of CASES) {
        expect(badgeFor(status).classList.length).toBeGreaterThan(1);
      }
    });

    it('still paints a badge for a state this build has not heard of', () => {
      const badge = badgeFor('a-state-added-later');
      expect(badge.classList.contains('status-neutral')).toBe(true);
      expect(badge.textContent!.trim()).toBe('a-state-added-later');
    });

    it('falls back to a dash when the record carries no state', () => {
      expect(badgeFor('').textContent!.trim()).toBe('-');
    });
  });
});
