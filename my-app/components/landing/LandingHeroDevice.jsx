// The landing hero's phone, the right-hand column of the split hero. The app
// screen is the community report illustration, so the hero's promise is carried
// by one image rather than a live-data mock.
import Image from 'next/image'
import heroArt from '@/app/business-images/Hero-Image/Community Civic Reporting and Connection.png'

export default function HeroDevice() {
  return (
    <div className="hero-device">
      <div className="hero-device-frame">
        <span className="hero-device-notch" aria-hidden="true" />
        <Image
          src={heroArt}
          alt="Neighbours reporting potholes, water and waste problems on a shared community map"
          loading="eager"
          sizes="(min-width: 900px) 340px, 260px"
          className="h-full w-full object-cover"
        />
        <span className="hero-device-home" aria-hidden="true" />
      </div>
    </div>
  )
}
