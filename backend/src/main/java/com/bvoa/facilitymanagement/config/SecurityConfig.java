package com.bvoa.facilitymanagement.config;

import com.bvoa.facilitymanagement.services.StaffUserDetailsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.function.Supplier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.csrf.CsrfTokenRequestHandler;
import org.springframework.security.web.csrf.XorCsrfTokenRequestAttributeHandler;
import org.springframework.util.StringUtils;

/** Defines API-wide authentication and session protection. */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    public static final String RAW_CSRF_TOKEN_ATTRIBUTE =
        SecurityConfig.class.getName() + ".RAW_CSRF_TOKEN";

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http, StaffUserDetailsService staffUserDetailsService) throws Exception {
        http
            .cors(Customizer.withDefaults())
            .csrf(csrf -> csrf
                .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                .csrfTokenRequestHandler(new SpaCsrfTokenRequestHandler()))
            .userDetailsService(staffUserDetailsService)
            .authorizeHttpRequests(authorize -> authorize
                .requestMatchers("/api/auth/csrf", "/api/auth/login", "/actuator/health")
                    .permitAll()
                .requestMatchers("/api/**").authenticated()
                .anyRequest().denyAll())
            .formLogin(login -> login
                .loginProcessingUrl("/api/auth/login")
                .successHandler((request, response, authentication) ->
                    response.setStatus(HttpServletResponse.SC_NO_CONTENT))
                .failureHandler((request, response, exception) ->
                    response.sendError(HttpServletResponse.SC_UNAUTHORIZED))
                .permitAll())
            .logout(logout -> logout
                .logoutUrl("/api/auth/logout")
                .invalidateHttpSession(true)
                .clearAuthentication(true)
                .deleteCookies("JSESSIONID"))
            .sessionManagement(session -> session.sessionFixation().migrateSession())
            .exceptionHandling(errors -> errors
                .authenticationEntryPoint((request, response, exception) ->
                    response.sendError(HttpServletResponse.SC_UNAUTHORIZED)));

        return http.build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /**
     * Supports a single-page app safely: browser requests send the raw token
     * from the XSRF-TOKEN cookie in the X-XSRF-TOKEN header, while server-rendered
     * forms keep Spring Security's XOR-masked token behavior.
     */
    private static final class SpaCsrfTokenRequestHandler
            extends CsrfTokenRequestAttributeHandler {

        private final CsrfTokenRequestHandler plainTokenHandler =
            new CsrfTokenRequestAttributeHandler();
        private final CsrfTokenRequestHandler xorTokenHandler =
            new XorCsrfTokenRequestAttributeHandler();

        @Override
        public void handle(
                HttpServletRequest request,
                HttpServletResponse response,
                Supplier<CsrfToken> csrfToken) {
            CsrfToken token = csrfToken.get();
            request.setAttribute(RAW_CSRF_TOKEN_ATTRIBUTE, token.getToken());
            xorTokenHandler.handle(request, response, () -> token);
        }

        @Override
        public String resolveCsrfTokenValue(
                HttpServletRequest request, CsrfToken csrfToken) {
            String headerValue = request.getHeader(csrfToken.getHeaderName());
            return (StringUtils.hasText(headerValue) ? plainTokenHandler : xorTokenHandler)
                .resolveCsrfTokenValue(request, csrfToken);
        }
    }
}
