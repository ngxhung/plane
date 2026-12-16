package com.example.vemaybay;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class VemaybayApplication {

	public static void main(String[] args) {
		SpringApplication.run(VemaybayApplication.class, args);
	}

}
