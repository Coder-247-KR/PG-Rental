import { useEffect, useMemo, useState } from 'react'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

const emptySignup = {
  name: '',
  email: '',
  password: '',
  phone: '',
  city: '',
  userType: 'tenant',
}

const emptyListing = {
  title: '',
  description: '',
  city: '',
  address: '',
  totalRooms: '',
  availableRooms: '',
  pricePerMonth: '',
  amenities: '',
  images: '',
}

function App() {
  const [activeView, setActiveView] = useState('listings')
  const [listings, setListings] = useState([])
  const [selectedListing, setSelectedListing] = useState(null)
  const [bookings, setBookings] = useState([])
  const [landlordListings, setLandlordListings] = useState([])
  const [landlordBookings, setLandlordBookings] = useState([])
  const [cityFilter, setCityFilter] = useState('')
  const [maxRentFilter, setMaxRentFilter] = useState('')
  const [availableOnly, setAvailableOnly] = useState(true)
  const [sortBy, setSortBy] = useState('latest')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [token, setToken] = useState(() => localStorage.getItem('pgToken') || '')
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('pgUser')
    return saved ? JSON.parse(saved) : null
  })
  const [loginForm, setLoginForm] = useState({ email: '', password: '' })
  const [signupForm, setSignupForm] = useState(emptySignup)
  const [listingForm, setListingForm] = useState(emptyListing)
  const [editingListingId, setEditingListingId] = useState('')
  const [bookingForm, setBookingForm] = useState({ checkInDate: '' })

  const isLandlord = user?.userType === 'landlord'
  const todayInput = new Date().toISOString().split('T')[0]

  const stats = useMemo(() => {
    const cities = new Set(listings.map((listing) => listing.city).filter(Boolean))
    const rooms = listings.reduce((total, listing) => total + Number(listing.availableRooms || 0), 0)
    return { cities: cities.size, rooms }
  }, [listings])

  const apiRequest = async (path, options = {}) => {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    })

    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      throw new Error(data.message || 'Something went wrong')
    }
    return data
  }

  const fetchListings = async (city = cityFilter, overrides = {}) => {
    setLoading(true)
    setMessage('')
    try {
      const effectiveMaxRent = overrides.maxRentFilter ?? maxRentFilter
      const effectiveAvailableOnly = overrides.availableOnly ?? availableOnly
      const effectiveSortBy = overrides.sortBy ?? sortBy
      const params = new URLSearchParams()
      if (city.trim()) params.set('city', city.trim())
      if (effectiveMaxRent) params.set('maxRent', effectiveMaxRent)
      if (effectiveAvailableOnly) params.set('availableOnly', 'true')
      if (effectiveSortBy) params.set('sort', effectiveSortBy)
      const query = params.toString() ? `?${params.toString()}` : ''
      const data = await apiRequest(`/pg-listings${query}`)
      setListings(data.listings || [])
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const fetchBookings = async () => {
    if (!token) return
    setLoading(true)
    setMessage('')
    try {
      const data = await apiRequest('/bookings/my')
      setBookings(data.bookings || [])
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const fetchLandlordDashboard = async () => {
    if (!token || !isLandlord) return
    setLoading(true)
    setMessage('')
    try {
      const [listingsData, bookingsData] = await Promise.all([
        apiRequest('/pg-listings/mine'),
        apiRequest('/bookings/landlord'),
      ])
      setLandlordListings(listingsData.listings || [])
      setLandlordBookings(bookingsData.bookings || [])
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let ignore = false

    const loadInitialListings = async () => {
      try {
        const response = await fetch(`${API_URL}/pg-listings`)
        const data = await response.json()

        if (!ignore && response.ok) {
          setListings(data.listings || [])
        }
      } catch {
        if (!ignore) {
          setMessage('Unable to load PG listings. Start the backend server and try again.')
        }
      }
    }

    loadInitialListings()

    return () => {
      ignore = true
    }
  }, [])

  const saveSession = (data) => {
    localStorage.setItem('pgToken', data.token)
    localStorage.setItem('pgUser', JSON.stringify(data.user))
    setToken(data.token)
    setUser(data.user)
    setActiveView('listings')
  }

  const handleSignup = async (event) => {
    event.preventDefault()
    setLoading(true)
    setMessage('')
    try {
      const data = await apiRequest('/auth/signup', {
        method: 'POST',
        body: JSON.stringify(signupForm),
      })
      saveSession({
        token: data.token,
        user: { ...data.user, userType: signupForm.userType, city: signupForm.city },
      })
      setSignupForm(emptySignup)
      setMessage('Account created successfully.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const handleLogin = async (event) => {
    event.preventDefault()
    setLoading(true)
    setMessage('')
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify(loginForm),
      })
      saveSession(data)
      setLoginForm({ email: '', password: '' })
      setMessage('Logged in successfully.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('pgToken')
    localStorage.removeItem('pgUser')
    setToken('')
    setUser(null)
    setBookings([])
    setActiveView('listings')
    setMessage('Logged out.')
  }

  const handleCreateListing = async (event) => {
    event.preventDefault()
    setLoading(true)
    setMessage('')
    try {
      const payload = {
        ...listingForm,
        totalRooms: Number(listingForm.totalRooms),
        availableRooms: Number(listingForm.availableRooms),
        pricePerMonth: Number(listingForm.pricePerMonth),
        amenities: listingForm.amenities.split(',').map((item) => item.trim()).filter(Boolean),
        images: listingForm.images.split(',').map((item) => item.trim()).filter(Boolean),
      }
      await apiRequest(editingListingId ? `/pg-listings/${editingListingId}` : '/pg-listings', {
        method: editingListingId ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      })
      setListingForm(emptyListing)
      setEditingListingId('')
      setMessage(editingListingId ? 'PG listing updated successfully.' : 'PG listing added successfully.')
      await fetchListings('')
      await fetchLandlordDashboard()
      setActiveView('landlord')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const startEditListing = (listing) => {
    setEditingListingId(listing._id)
    setListingForm({
      title: listing.title || '',
      description: listing.description || '',
      city: listing.city || '',
      address: listing.address || '',
      totalRooms: String(listing.totalRooms ?? ''),
      availableRooms: String(listing.availableRooms ?? ''),
      pricePerMonth: String(listing.pricePerMonth ?? ''),
      amenities: listing.amenities?.join(', ') || '',
      images: listing.images?.join(', ') || '',
    })
    setActiveView('add')
  }

  const deleteListing = async (listingId) => {
    if (!window.confirm('Delete this PG listing?')) return
    setLoading(true)
    setMessage('')
    try {
      await apiRequest(`/pg-listings/${listingId}`, { method: 'DELETE' })
      setMessage('PG listing deleted.')
      await fetchListings('')
      await fetchLandlordDashboard()
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const updateBookingStatus = async (bookingId, status) => {
    setLoading(true)
    setMessage('')
    try {
      await apiRequest(`/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setMessage(`Booking ${status}.`)
      await fetchLandlordDashboard()
      await fetchListings('')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const cancelBooking = async (bookingId) => {
    setLoading(true)
    setMessage('')
    try {
      await apiRequest(`/bookings/${bookingId}/cancel`, { method: 'PATCH' })
      setMessage('Booking cancelled.')
      await fetchBookings()
      await fetchListings('')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const beginPayment = async (booking) => {
    setLoading(true)
    setMessage('')
    try {
      const data = await apiRequest('/payments/create-intent', {
        method: 'POST',
        body: JSON.stringify({ bookingId: booking._id }),
      })

      if (!window.Razorpay) {
        throw new Error('Razorpay Checkout did not load. Check your internet connection and try again.')
      }

      const checkout = new window.Razorpay({
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: 'StayNest PG',
        description: booking.pgListingId?.title || 'PG booking payment',
        order_id: data.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        notes: {
          bookingId: booking._id,
        },
        handler: async (response) => {
          try {
            await apiRequest('/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                bookingId: booking._id,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            })
            setMessage('Payment successful. Booking confirmed.')
            await fetchBookings()
          } catch (error) {
            setMessage(error.message)
          }
        },
        modal: {
          ondismiss: () => setMessage('Payment cancelled. You can try again from My Bookings.'),
        },
        theme: {
          color: '#26312b',
        },
      })

      checkout.open()
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const handleBook = async (event) => {
    event.preventDefault()
    if (!selectedListing) return
    if (selectedListing.availableRooms < 1) {
      setMessage('No rooms are currently available for this PG.')
      return
    }
    setLoading(true)
    setMessage('')
    try {
      await apiRequest('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          pgListingId: selectedListing._id,
          checkInDate: bookingForm.checkInDate,
          totalAmount: selectedListing.pricePerMonth,
        }),
      })
      setBookingForm({ checkInDate: '' })
      setMessage('Booking request created. Payment can be added next.')
      await fetchBookings()
      setActiveView('bookings')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  const openDetails = (listing) => {
    setSelectedListing(listing)
    setActiveView('details')
    setMessage('')
  }

  const visibleListings = listings

  return (
    <main className="app-shell">
      <nav className="topbar">
        <button className="brand" type="button" onClick={() => setActiveView('listings')}>
          StayNest PG
        </button>
        <div className="nav-actions">
          <button className={activeView === 'listings' ? 'active' : ''} onClick={() => setActiveView('listings')} type="button">
            Listings
          </button>
          {isLandlord && (
            <button className={activeView === 'landlord' ? 'active' : ''} onClick={() => { setActiveView('landlord'); fetchLandlordDashboard() }} type="button">
              Dashboard
            </button>
          )}
          {isLandlord && (
            <button className={activeView === 'add' ? 'active' : ''} onClick={() => { setEditingListingId(''); setListingForm(emptyListing); setActiveView('add') }} type="button">
              Add PG
            </button>
          )}
          {user && (
            <button className={activeView === 'bookings' ? 'active' : ''} onClick={() => { setActiveView('bookings'); fetchBookings() }} type="button">
              My Bookings
            </button>
          )}
          {user ? (
            <button onClick={handleLogout} type="button">Logout</button>
          ) : (
            <button className={activeView === 'auth' ? 'active' : ''} onClick={() => setActiveView('auth')} type="button">
              Login
            </button>
          )}
        </div>
      </nav>

      <section className="hero-panel">
        <div>
          <p className="eyebrow">Verified rooms, simple booking</p>
          <h1>Find a practical PG near your college or workplace.</h1>
          <p className="hero-copy">
            Browse available rooms, compare monthly rent, and request a booking without chasing phone numbers all day.
          </p>
        </div>
        <div className="stat-grid" aria-label="Listing summary">
          <span><strong>{listings.length}</strong> PG listings</span>
          <span><strong>{stats.rooms}</strong> rooms open</span>
          <span><strong>{stats.cities}</strong> cities</span>
        </div>
      </section>

      {message && <p className="notice">{message}</p>}

      {activeView === 'listings' && (
        <section className="content-section">
          <div className="section-head">
            <div>
              <p className="eyebrow">Explore</p>
              <h2>Available PGs</h2>
            </div>
            <form className="search-row" onSubmit={(event) => { event.preventDefault(); fetchListings(cityFilter) }}>
              <input value={cityFilter} onChange={(event) => setCityFilter(event.target.value)} placeholder="Search city" />
              <input type="number" min="1" value={maxRentFilter} onChange={(event) => setMaxRentFilter(event.target.value)} placeholder="Max rent" />
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                <option value="latest">Latest</option>
                <option value="rentLow">Rent low</option>
                <option value="rentHigh">Rent high</option>
              </select>
              <label className="inline-check">
                <input type="checkbox" checked={availableOnly} onChange={(event) => setAvailableOnly(event.target.checked)} />
                Available
              </label>
              <button type="submit" disabled={loading}>Search</button>
              <button type="button" onClick={() => { setCityFilter(''); setMaxRentFilter(''); setAvailableOnly(true); setSortBy('latest'); fetchListings('', { maxRentFilter: '', availableOnly: true, sortBy: 'latest' }) }}>Clear</button>
            </form>
          </div>

          <div className="listing-grid">
            {visibleListings.map((listing) => (
              <article className="listing-card" key={listing._id}>
                <div className="listing-image">
                  {listing.images?.[0] ? <img src={listing.images[0]} alt={listing.title} /> : <span>{listing.city?.slice(0, 2).toUpperCase() || 'PG'}</span>}
                </div>
                <div className="card-body">
                  <div>
                    <p className="eyebrow">{listing.city}</p>
                    <h3>{listing.title}</h3>
                    <p>{listing.address}</p>
                  </div>
                  <div className="card-meta">
                    <span>Rs {Number(listing.pricePerMonth).toLocaleString('en-IN')}/month</span>
                    <span>{listing.availableRooms}/{listing.totalRooms} rooms</span>
                  </div>
                  <button type="button" onClick={() => openDetails(listing)}>View details</button>
                </div>
              </article>
            ))}
          </div>

          {!loading && visibleListings.length === 0 && <p className="empty-state">No PG listings found yet.</p>}
        </section>
      )}

      {activeView === 'auth' && (
        <section className="two-column">
          <form className="panel-form" onSubmit={handleLogin}>
            <p className="eyebrow">Welcome back</p>
            <h2>Login</h2>
            <input type="email" value={loginForm.email} onChange={(event) => setLoginForm({ ...loginForm, email: event.target.value })} placeholder="Email" required />
            <input type="password" value={loginForm.password} onChange={(event) => setLoginForm({ ...loginForm, password: event.target.value })} placeholder="Password" required />
            <button type="submit" disabled={loading}>Login</button>
          </form>

          <form className="panel-form" onSubmit={handleSignup}>
            <p className="eyebrow">New here</p>
            <h2>Create account</h2>
            <input value={signupForm.name} onChange={(event) => setSignupForm({ ...signupForm, name: event.target.value })} placeholder="Full name" required />
            <input type="email" value={signupForm.email} onChange={(event) => setSignupForm({ ...signupForm, email: event.target.value })} placeholder="Email" required />
            <input type="password" value={signupForm.password} onChange={(event) => setSignupForm({ ...signupForm, password: event.target.value })} placeholder="Password" minLength="6" required />
            <input value={signupForm.phone} onChange={(event) => setSignupForm({ ...signupForm, phone: event.target.value })} placeholder="Phone" required />
            <input value={signupForm.city} onChange={(event) => setSignupForm({ ...signupForm, city: event.target.value })} placeholder="City" />
            <select value={signupForm.userType} onChange={(event) => setSignupForm({ ...signupForm, userType: event.target.value })}>
              <option value="tenant">Tenant</option>
              <option value="landlord">Landlord</option>
            </select>
            <button type="submit" disabled={loading}>Sign up</button>
          </form>
        </section>
      )}

      {activeView === 'add' && (
        <section className="content-section narrow">
          <form className="panel-form" onSubmit={handleCreateListing}>
            <p className="eyebrow">Landlord tools</p>
            <h2>{editingListingId ? 'Edit PG Listing' : 'Add PG Listing'}</h2>
            <input value={listingForm.title} onChange={(event) => setListingForm({ ...listingForm, title: event.target.value })} placeholder="PG title" required />
            <textarea value={listingForm.description} onChange={(event) => setListingForm({ ...listingForm, description: event.target.value })} placeholder="Description" required />
            <div className="form-grid">
              <input value={listingForm.city} onChange={(event) => setListingForm({ ...listingForm, city: event.target.value })} placeholder="City" required />
              <input value={listingForm.address} onChange={(event) => setListingForm({ ...listingForm, address: event.target.value })} placeholder="Address" required />
              <input type="number" min="1" value={listingForm.totalRooms} onChange={(event) => setListingForm({ ...listingForm, totalRooms: event.target.value })} placeholder="Total rooms" required />
              <input type="number" min="0" value={listingForm.availableRooms} onChange={(event) => setListingForm({ ...listingForm, availableRooms: event.target.value })} placeholder="Available rooms" required />
              <input type="number" min="1" value={listingForm.pricePerMonth} onChange={(event) => setListingForm({ ...listingForm, pricePerMonth: event.target.value })} placeholder="Monthly rent" required />
              <input value={listingForm.amenities} onChange={(event) => setListingForm({ ...listingForm, amenities: event.target.value })} placeholder="Amenities, comma separated" />
            </div>
            <input value={listingForm.images} onChange={(event) => setListingForm({ ...listingForm, images: event.target.value })} placeholder="Image URLs, comma separated" />
            <button type="submit" disabled={loading}>{editingListingId ? 'Save changes' : 'Publish PG'}</button>
            {editingListingId && <button type="button" onClick={() => { setEditingListingId(''); setListingForm(emptyListing) }}>Cancel edit</button>}
          </form>
        </section>
      )}

      {activeView === 'landlord' && isLandlord && (
        <section className="dashboard-grid">
          <div className="content-section">
            <div className="section-head">
              <div>
                <p className="eyebrow">Manage</p>
                <h2>Your PGs</h2>
              </div>
              <button type="button" onClick={fetchLandlordDashboard}>Refresh</button>
            </div>
            <div className="manage-list">
              {landlordListings.map((listing) => (
                <article className="manage-item" key={listing._id}>
                  <div>
                    <strong>{listing.title}</strong>
                    <p>{listing.address}, {listing.city}</p>
                    <div className="card-meta">
                      <span>Rs {Number(listing.pricePerMonth).toLocaleString('en-IN')}</span>
                      <span>{listing.availableRooms}/{listing.totalRooms} rooms</span>
                    </div>
                  </div>
                  <div className="item-actions">
                    <button type="button" onClick={() => startEditListing(listing)}>Edit</button>
                    <button type="button" onClick={() => deleteListing(listing._id)}>Delete</button>
                  </div>
                </article>
              ))}
            </div>
            {!loading && landlordListings.length === 0 && <p className="empty-state">No PG listings added yet.</p>}
          </div>

          <div className="content-section">
            <div className="section-head">
              <div>
                <p className="eyebrow">Requests</p>
                <h2>Booking Requests</h2>
              </div>
            </div>
            <div className="manage-list">
              {landlordBookings.map((booking) => (
                <article className="manage-item" key={booking._id}>
                  <div>
                    <strong>{booking.pgListingId?.title || 'PG booking'}</strong>
                    <p>{booking.userId?.name} · {booking.userId?.phone}</p>
                    <p>Check-in: {new Date(booking.checkInDate).toLocaleDateString()}</p>
                    <div className="card-meta">
                      <span>{booking.status}</span>
                      <span>{booking.paymentStatus}</span>
                    </div>
                  </div>
                  <div className="item-actions">
                    <button type="button" disabled={booking.status !== 'pending'} onClick={() => updateBookingStatus(booking._id, 'confirmed')}>Confirm</button>
                    <button type="button" disabled={['rejected', 'cancelled', 'completed'].includes(booking.status)} onClick={() => updateBookingStatus(booking._id, 'rejected')}>Reject</button>
                    <button type="button" disabled={booking.status !== 'confirmed'} onClick={() => updateBookingStatus(booking._id, 'active')}>Active</button>
                    <button type="button" disabled={!['confirmed', 'active'].includes(booking.status)} onClick={() => updateBookingStatus(booking._id, 'completed')}>Complete</button>
                  </div>
                </article>
              ))}
            </div>
            {!loading && landlordBookings.length === 0 && <p className="empty-state">No booking requests yet.</p>}
          </div>
        </section>
      )}

      {activeView === 'details' && selectedListing && (
        <section className="details-layout">
          <article className="details-card">
            <button className="text-button" type="button" onClick={() => setActiveView('listings')}>Back to listings</button>
            <div className="details-image">
              {selectedListing.images?.[0] ? <img src={selectedListing.images[0]} alt={selectedListing.title} /> : <span>{selectedListing.city}</span>}
            </div>
            <p className="eyebrow">{selectedListing.city}</p>
            <h2>{selectedListing.title}</h2>
            <p>{selectedListing.description}</p>
            <div className="card-meta">
              <span>Rs {Number(selectedListing.pricePerMonth).toLocaleString('en-IN')}/month</span>
              <span>{selectedListing.availableRooms} available rooms</span>
            </div>
            <p className="address">{selectedListing.address}</p>
            {!!selectedListing.amenities?.length && (
              <div className="chips">
                {selectedListing.amenities.map((amenity) => <span key={amenity}>{amenity}</span>)}
              </div>
            )}
          </article>

          <form className="panel-form booking-panel" onSubmit={handleBook}>
            <p className="eyebrow">Request stay</p>
            <h2>Book this PG</h2>
            {user ? (
              <>
                <input type="date" min={todayInput} value={bookingForm.checkInDate} onChange={(event) => setBookingForm({ checkInDate: event.target.value })} required />
                <p className="price-line">Amount: Rs {Number(selectedListing.pricePerMonth).toLocaleString('en-IN')}</p>
                <button type="submit" disabled={loading || isLandlord || selectedListing.availableRooms < 1}>Create booking</button>
                {isLandlord && <p className="form-note">Landlord accounts cannot create tenant bookings.</p>}
                {selectedListing.availableRooms < 1 && <p className="form-note">No rooms are currently available.</p>}
              </>
            ) : (
              <>
                <p className="form-note">Login as a tenant to request a booking.</p>
                <button type="button" onClick={() => setActiveView('auth')}>Login to book</button>
              </>
            )}
          </form>
        </section>
      )}

      {activeView === 'bookings' && (
        <section className="content-section narrow">
          <div className="section-head">
            <div>
              <p className="eyebrow">Your stays</p>
              <h2>My Bookings</h2>
            </div>
            <button type="button" onClick={fetchBookings}>Refresh</button>
          </div>
          <div className="booking-list">
            {bookings.map((booking) => (
              <article className="booking-item" key={booking._id}>
                <div>
                  <strong>{booking.pgListingId?.title || `Booking #${booking._id.slice(-6)}`}</strong>
                  {booking.pgListingId?.address && (
                    <p>{booking.pgListingId.address}, {booking.pgListingId.city}</p>
                  )}
                  <p>Check-in: {new Date(booking.checkInDate).toLocaleDateString()}</p>
                </div>
                <div>
                  <span>{booking.status}</span>
                  <span>{booking.paymentStatus}</span>
                  <strong>Rs {Number(booking.totalAmount).toLocaleString('en-IN')}</strong>
                  {booking.paymentStatus !== 'paid' && !['cancelled', 'rejected', 'completed'].includes(booking.status) && (
                    <button type="button" onClick={() => beginPayment(booking)}>Pay</button>
                  )}
                  {!['cancelled', 'rejected', 'completed'].includes(booking.status) && (
                    <button type="button" onClick={() => cancelBooking(booking._id)}>Cancel</button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {!loading && bookings.length === 0 && <p className="empty-state">No bookings yet.</p>}
        </section>
      )}
    </main>
  )
}

export default App
