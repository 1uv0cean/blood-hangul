# Build a throwaway Xcode project in the hosted runner's temporary directory.
require 'xcodeproj'

project = Xcodeproj::Project.new('Playground.xcodeproj')
app = project.new_target(:application, 'Playground', :ios, '17.0')
tests = project.new_target(:ui_test_bundle, 'KeyboardTests', :ios, '17.0')
tests.add_dependency(app)
[[app, 'App.swift'], [tests, 'KeyboardTests.swift']].each do |target, file|
  target.source_build_phase.add_file_reference(project.main_group.new_file(file))
  target.build_configurations.each do |config|
    config.build_settings.update(
      'GENERATE_INFOPLIST_FILE' => 'YES',
      'PRODUCT_BUNDLE_IDENTIFIER' => "dev.bloodhangul.#{target.name}",
      'SWIFT_VERSION' => '5.0',
      'TARGETED_DEVICE_FAMILY' => '1'
    )
    if target == tests
      config.build_settings['TEST_TARGET_NAME'] = app.name
    else
      config.build_settings['INFOPLIST_KEY_UILaunchScreen_Generation'] = 'YES'
    end
  end
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.set_launch_target(app)
scheme.add_test_target(tests)
scheme.save_as(project.path, app.name, true)
