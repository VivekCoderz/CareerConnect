import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSelector } from 'react-redux'
import { submitProgramEnquiry } from '../../services/programService'
import { getCaptchaToken } from '../../utils/captcha'
import { TERMS_VERSION } from '../../config/legal'
import ProgramEnquiryModal from './ProgramEnquiryModal'

vi.mock('react-redux', () => ({ useSelector: vi.fn() }))
vi.mock('../../services/programService', () => ({ submitProgramEnquiry: vi.fn() }))
vi.mock('../../utils/captcha', () => ({ getCaptchaToken: vi.fn() }))

const PROGRAM = { slug: 'full-stack-web-development', title: 'Full Stack Web Development' }

const renderForm = ({ user = null, onClose = vi.fn() } = {}) => {
  useSelector.mockImplementation((select) => select({ auth: { user } }))
  render(
    <MemoryRouter>
      <ProgramEnquiryModal program={PROGRAM} onClose={onClose} />
    </MemoryRouter>,
  )
  return { onClose }
}

// Labels read "Full name *" and may be followed by the field's error, so match the start.
const input = (label) => screen.getByLabelText(new RegExp(`^${label}`))
const type = (label, value) => fireEvent.change(input(label), { target: { value } })
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send enquiry' }))

const fillValidForm = () => {
  type('Full name', '  Asha Verma ')
  type('Email', ' asha@example.com ')
  type('Mobile number', '98765 43210')
  type('City', 'Nashik')
  type('College', 'Sandip University')
  type('Degree', 'B.Tech CSE')
  type('Year of study', '3')
  type('Preferred level', 'foundation')
  type('Anything you', '  Weekend batch? ')
  fireEvent.click(screen.getByRole('checkbox'))
}

beforeEach(() => {
  vi.clearAllMocks()
  getCaptchaToken.mockResolvedValue('captcha-token')
})

describe('programme enquiry form (C14)', () => {
  it('shows an error for every required field and sends nothing', async () => {
    renderForm()
    send()

    for (const message of [
      'Enter your name (2 to 50 characters).',
      'Enter a valid email.',
      'Enter a valid 10-digit mobile number.',
      'Enter your college (up to 150 characters).',
      'Enter your degree (up to 100 characters).',
      'Choose your year of study.',
      'Enter your city (up to 100 characters).',
      'Choose a level.',
      'Please agree so our team can contact you.',
    ]) {
      expect(screen.getByText(message)).toBeInTheDocument()
    }
    expect(input('Full name')).toHaveAttribute('aria-invalid', 'true')
    expect(submitProgramEnquiry).not.toHaveBeenCalled()
    expect(getCaptchaToken).not.toHaveBeenCalled()
  })

  it('needs the consent box even when everything else is filled', () => {
    renderForm()
    fillValidForm()
    fireEvent.click(screen.getByRole('checkbox'))
    send()

    expect(screen.getByText('Please agree so our team can contact you.')).toBeInTheDocument()
    expect(submitProgramEnquiry).not.toHaveBeenCalled()
  })

  it('rejects a mobile number that is not an Indian mobile', () => {
    renderForm()
    fillValidForm()
    type('Mobile number', '1234567890')
    send()

    expect(screen.getByText('Enter a valid 10-digit mobile number.')).toBeInTheDocument()
    expect(submitProgramEnquiry).not.toHaveBeenCalled()
  })

  it('keeps only digits in the mobile number, up to 10', () => {
    renderForm()
    type('Mobile number', '+91 98765-432109')
    expect(input('Mobile number')).toHaveValue('9198765432')
  })

  it('clears a field error as soon as the field changes', () => {
    renderForm()
    send()
    expect(screen.getByText('Enter a valid email.')).toBeInTheDocument()

    type('Email', 'a')
    expect(screen.queryByText('Enter a valid email.')).not.toBeInTheDocument()
  })

  it('prefills from the logged-in account', () => {
    renderForm({
      user: { fullName: 'Asha Verma', email: 'asha@example.com', phone: '+91 98765 43210', college: 'Sandip University', course: 'B.Tech', city: 'Nashik' },
    })

    expect(input('Full name')).toHaveValue('Asha Verma')
    expect(input('Email')).toHaveValue('asha@example.com')
    expect(input('Mobile number')).toHaveValue('9876543210')
    expect(input('College')).toHaveValue('Sandip University')
    expect(input('Degree')).toHaveValue('B.Tech')
    expect(input('City')).toHaveValue('Nashik')
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })

  it('sends a trimmed enquiry with consent and a captcha token, then shows the reference number', async () => {
    submitProgramEnquiry.mockResolvedValue({ success: true, reference: 'E2P-AB12CD' })
    renderForm()
    fillValidForm()
    send()

    expect(await screen.findByText('E2P-AB12CD')).toBeInTheDocument()
    expect(getCaptchaToken).toHaveBeenCalledWith('program_enquiry')
    expect(submitProgramEnquiry).toHaveBeenCalledWith('full-stack-web-development', {
      name: 'Asha Verma',
      email: 'asha@example.com',
      countryCode: '+91',
      phone: '9876543210',
      college: 'Sandip University',
      degree: 'B.Tech CSE',
      yearOfStudy: '3',
      city: 'Nashik',
      level: 'foundation',
      message: 'Weekend batch?',
      acceptedTerms: true,
      termsVersion: TERMS_VERSION,
      captchaToken: 'captcha-token',
    })
    expect(screen.getByRole('status')).toHaveTextContent('What happens next')
    expect(screen.queryByRole('button', { name: 'Send enquiry' })).not.toBeInTheDocument()
  })

  it('disables the button while sending', async () => {
    let finish
    submitProgramEnquiry.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    renderForm()
    fillValidForm()
    send()

    expect(await screen.findByRole('button', { name: 'Sending...' })).toBeDisabled()
    finish({ reference: 'E2P-AB12CD' })
    expect(await screen.findByText('E2P-AB12CD')).toBeInTheDocument()
  })

  it.each([
    [409, { message: 'You already have an open enquiry for this programme.' }, 'You already have an open enquiry for this programme.'],
    [429, {}, 'Too many enquiries from this connection. Please try again in a little while.'],
    [500, {}, "We couldn't send your enquiry. Please try again."],
  ])('explains a %i from the server', async (status, data, shown) => {
    submitProgramEnquiry.mockRejectedValue({ response: { status, data } })
    renderForm()
    fillValidForm()
    send()

    expect(await screen.findByRole('alert')).toHaveTextContent(shown)
    expect(screen.getByRole('button', { name: 'Send enquiry' })).toBeEnabled()
  })

  it('puts a server validation error next to its field', async () => {
    submitProgramEnquiry.mockRejectedValue({ response: { status: 400, data: { field: 'email', message: 'Use a permanent email address.' } } })
    renderForm()
    fillValidForm()
    send()

    expect(await screen.findByText('Use a permanent email address.')).toBeInTheDocument()
    expect(input('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  it('closes with Escape and the close button', () => {
    const { onClose } = renderForm()
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('says it is an enquiry, not an enrolment, and links the privacy policy', () => {
    renderForm()
    expect(screen.getByText(/This is not an\s+enrolment and there is nothing to pay now/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy')
  })
})

describe('programme enquiry form without a captcha', () => {
  it('shows a notice when the captcha cannot load', async () => {
    getCaptchaToken.mockRejectedValue(new Error('reCAPTCHA failed to load'))
    renderForm()
    fillValidForm()
    send()

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent("We couldn't send your enquiry. Please try again."))
    expect(submitProgramEnquiry).not.toHaveBeenCalled()
  })
})
