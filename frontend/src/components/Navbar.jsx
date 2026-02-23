import { Link, useLocation } from 'react-router-dom'
import { Button } from './ui/Button'
import { Home, Plus } from 'lucide-react'
import Logo from '../../images/Logo.png'

const Navbar = () => {
  const location = useLocation()

  return (
    <nav className="border-b bg-card">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center space-x-4">
            <Link to="/" className="flex items-center space-x-2">
              <img src={Logo} alt="Auto Attendance" className="h-20 w-20" />
              {/* <span className="text-xl font-bold text-primary">Auto Attendance</span> */}
            </Link>
          </div>
          
          <div className="flex items-center space-x-2">
            <Button
              variant={location.pathname === '/' ? 'default' : 'ghost'}
              size="sm"
              asChild
            >
              <Link to="/">
                <Home className="h-4 w-4 mr-2" />
                Dashboard
              </Link>
            </Button>
            
            <Button
              variant={location.pathname === '/create' ? 'default' : 'ghost'}
              size="sm"
              asChild
            >
              <Link to="/create">
                <Plus className="h-4 w-4 mr-2" />
                Create Sheet
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </nav>
  )
}

export default Navbar
