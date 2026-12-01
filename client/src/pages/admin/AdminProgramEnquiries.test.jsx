import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as service from '../../services/adminProgramEnquiryService'
import AdminProgramEnquiries from './AdminProgramEnquiries'

vi.mock('../../components/admin/AdminLayout', () => ({ default: ({ children }) => <div>{children}</div> }))
vi.mock('../../services/adminProgramEnquiryService', () => ({
  getProgramOptions: vi.fn(),
  getProgramEnquiries: vi.fn(),
  updateProgramEnquiry: vi.fn(),
  exportProgramEnquiriesCsv: vi.fn(),
  saveCsv: vi.fn(),
}))

const NEW_ENQUIRY = {
  _id: '6a0000000000000000000001',
  reference: 'E2P-AB12CD',
  programSlug: 'full-stack-web-development',
  programTitle: 'Full Stack Web Development',
  name: 'Asha Verma',
  email: 'asha@example.com',
  countryCode: '+91',
  phone: '9876543210',
  college: 'Sandip University',
  degree: 'B.Tech',
  yearOfStudy: '3',
  city: 'Nashik',
  level: 'foundation',
  message: 'Is it weekend friendly?',
  user: null,
  status: 'New',
  history: [],
  createdAt: '2026-11-27T06:30:00.000Z',
}
const CONTACTED_ENQUIRY = {
  ...NEW_ENQUIRY,
  _id: '6a0000000000000000000002',
  reference: 'E2P-ZZ99YY',
  name: 'Rohan Patil',
  email: 'rohan@example.com',
  status: 'Contacted',
}
const COUNTS = { New: 1, Contacted: 1, Enrolled: 0, 'Not interested': 0 }

const listResponse = (enquiries, pagination = { page: 1, limit: 25, total: enquiries.length, pages: 1 }) => ({
  success: true,
  data: { enquiries, statusCounts: COUNTS, statuses: Object.keys(COUNTS), pagination },
})

const lastListParams = () => service.getProgramEnquiries.mock.calls.at(-1)[0]

beforeEach(() => {
  vi.clearAllMocks()
  service.getProgramOptions.mockResolvedValue({
    programs: [{ slug: 'full-stack-web-development', title: 'Full Stack Web Development' }],
  })
  service.getProgramEnquiries.mockResolvedValue(listResponse([NEW_ENQUIRY, CONTACTED_ENQUIRY]))
})

describe('programme enquiries admin page (C15)', () => {
  it('lists enquiries with status counts and highlights new ones', async () => {
    render(<AdminProgramEnquiries />)

    const asha = await screen.findByRole('button', { name: /Asha Verma/ })
    expect(screen.getByRole('button', { name: /Rohan Patil/ })).toBeInTheDocument()
    expect(asha.className).toMatch(/amber/)
    expect(screen.getByRole('button', { name: /Rohan Patil/ }).className).not.toMatch(/amber/)
    expect(screen.getByRole('tab', { name: /All\s*2/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('option', { name: 'Full Stack Web Development' })).toBeInTheDocument()
    expect(lastListParams()).toEqual({ page: 1, limit: 25 })
  })

  it('filters by status, programme and search on the server, from page 1', async () => {
    render(<AdminProgramEnquiries />)
    await screen.findByRole('button', { name: /Asha Verma/ })

    fireEvent.click(screen.getByRole('tab', { name: /^New/ }))
    await waitFor(() => expect(lastListParams()).toEqual({ status: 'New', page: 1, limit: 25 }))

    fireEvent.change(screen.getByLabelText('Programme'), { target: { value: 'full-stack-web-development' } })
    await waitFor(() => expect(lastListParams()).toMatchObject({ program: 'full-stack-web-development', status: 'New' }))

    fireEvent.change(screen.getByLabelText('Search enquiries'), { target: { value: '  asha ' } })
    await waitFor(() => expect(lastListParams()).toMatchObject({ search: 'asha', page: 1 }))
  })

  it('pages through results', async () => {
    service.getProgramEnquiries.mockResolvedValue(
      listResponse([NEW_ENQUIRY], { page: 1, limit: 25, total: 30, pages: 2 }),
    )
    render(<AdminProgramEnquiries />)
    expect(await screen.findByText(/Page 1 of 2/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Next/ }))
    await waitFor(() => expect(lastListParams()).toMatchObject({ page: 2 }))
  })

  it('shows every field in the drawer and saves a status change with a note', async () => {
    const updated = {
      ...NEW_ENQUIRY,
      status: 'Contacted',
      history: [{ from: 'New', to: 'Contacted', note: 'Call back Monday', byName: 'Staging Super Admin', at: '2026-11-28T10:00:00.000Z' }],
    }
    service.updateProgramEnquiry.mockResolvedValue({ success: true, data: { enquiry: updated } })
    render(<AdminProgramEnquiries />)

    fireEvent.click(await screen.findByRole('button', { name: /Asha Verma/ }))
    const drawer = screen.getByRole('dialog')
    for (const text of ['asha@example.com', '+91 9876543210', 'Sandip University', 'B.Tech', '3rd year', 'Nashik', 'Foundation', 'Is it weekend friendly?']) {
      expect(within(drawer).getByText(text)).toBeInTheDocument()
    }

    fireEvent.change(within(drawer).getByLabelText('Status'), { target: { value: 'Contacted' } })
    fireEvent.change(within(drawer).getByLabelText(/Note/), { target: { value: ' Call back Monday ' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(service.updateProgramEnquiry).toHaveBeenCalledWith(NEW_ENQUIRY._id, { status: 'Contacted', note: 'Call back Monday' }),
    )
    expect(await within(screen.getByRole('dialog')).findByText('Call back Monday')).toBeInTheDocument()
    expect(within(screen.getByRole('dialog')).getByText('New → Contacted')).toBeInTheDocument()
  })

  it('asks for a change before saving and shows server errors', async () => {
    service.updateProgramEnquiry.mockRejectedValue({
      response: { status: 409, data: { message: 'This student already has another open enquiry for this programme.' } },
    })
    render(<AdminProgramEnquiries />)
    fireEvent.click(await screen.findByRole('button', { name: /Rohan Patil/ }))
    const drawer = screen.getByRole('dialog')

    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))
    expect(within(drawer).getByRole('alert')).toHaveTextContent('Change the status or add a note.')
    expect(service.updateProgramEnquiry).not.toHaveBeenCalled()

    fireEvent.change(within(drawer).getByLabelText('Status'), { target: { value: 'New' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))
    expect(await within(drawer).findByText('This student already has another open enquiry for this programme.')).toBeInTheDocument()
  })

  it('closes the drawer with Escape', async () => {
    render(<AdminProgramEnquiries />)
    fireEvent.click(await screen.findByRole('button', { name: /Asha Verma/ }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('exports a CSV with the current filters', async () => {
    const blob = new Blob(['csv'])
    service.exportProgramEnquiriesCsv.mockResolvedValue(blob)
    render(<AdminProgramEnquiries />)
    await screen.findByRole('button', { name: /Asha Verma/ })

    fireEvent.click(screen.getByRole('tab', { name: /^Contacted/ }))
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }))

    await waitFor(() => expect(service.exportProgramEnquiriesCsv).toHaveBeenCalledWith({ status: 'Contacted' }))
    expect(service.saveCsv).toHaveBeenCalledWith(blob, expect.stringMatching(/^programme-enquiries-\d{4}-\d{2}-\d{2}\.csv$/))
  })

  it('shows an empty state and a load error', async () => {
    service.getProgramEnquiries.mockResolvedValueOnce(listResponse([]))
    const { unmount } = render(<AdminProgramEnquiries />)
    expect(await screen.findByText('No enquiries yet')).toBeInTheDocument()
    unmount()

    service.getProgramEnquiries.mockRejectedValueOnce({ response: { status: 403, data: { message: 'Access denied' } } })
    render(<AdminProgramEnquiries />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Access denied')
  })
})
