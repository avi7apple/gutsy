Pod::Spec.new do |s|
  s.name           = 'GutsyVision'
  s.version        = '1.0.0'
  s.summary        = 'Reads the printed text on a grocery package with Apple Vision, on the phone.'
  s.description    = 'Local Expo module for Gutsy Photo mode.'
  s.author         = 'Gutsy'
  s.homepage       = 'https://gutsy.app'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision', 'UIKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
