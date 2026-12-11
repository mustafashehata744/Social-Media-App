import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ErrorState from './ErrorState'

describe('ErrorState', () => {
  it('says what failed and offers a retry', async () => {
    const onRetry = vi.fn()
    render(
      <ErrorState
        title="تعذّر تحميل المنشورات"
        description="مش قادر أوصل للخادم"
        retryLabel="حاول تاني"
        onRetry={onRetry}
      />,
    )

    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByText('تعذّر تحميل المنشورات')).toBeTruthy()
    expect(screen.getByText('مش قادر أوصل للخادم')).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'حاول تاني' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
